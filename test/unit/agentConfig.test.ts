import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { discoverAgentConfiguration } from '../../src/agentConfig/agentDiscovery';
import { agentHomes } from '../../src/agentConfig/agentHomes';
import {
  addClaudePermissions,
  setJsonModel,
  setTomlModel,
} from '../../src/agentConfig/configEdits';
import { applyDefaultModel, planDefaultModel } from '../../src/agentConfig/defaultModel';
import type { AgentHomes } from '../../src/agentConfig/models';
import {
  applyPromptReductions,
  planPromptReduction,
  validateRoutineCommand,
} from '../../src/agentConfig/promptReduction';
import { SafeConfigurationWriter } from '../../src/agentConfig/safeConfigurationWriter';
import {
  applySafetyPolicies,
  compileSafetyPolicy,
  supportedScopes,
} from '../../src/agentConfig/safetyPolicy';
import { toAgentSettingsViewModel } from '../../src/webviews/agentSettings/viewModelMapper';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-config-')));
  roots.push(root);
  return root;
};
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

const setup = async () => {
  const home = await createRoot();
  const project = await createRoot();
  const homes: AgentHomes = {
    codexHome: path.join(home, '.codex'),
    claudeHome: path.join(home, '.claude'),
    geminiHome: path.join(home, '.gemini'),
  };
  const writer = new SafeConfigurationWriter(path.join(home, 'backups'));
  return { home, project, homes, writer };
};

describe('safety rules', () => {
  it('offers the same scopes as IntelliJ', () => {
    expect(supportedScopes('codex', 'noGitPush', true)).toEqual(['project', 'user']);
    expect(supportedScopes('gemini', 'noGitPush', true)).toEqual(['user']);
    expect(supportedScopes('codex', 'protectedFiles', true)).toEqual([]);
    expect(supportedScopes('claude', 'protectedFiles', true)).toEqual(['project']);
    expect(supportedScopes('claude', 'noGitPush', false)).toEqual(['user']);
  });

  it('writes a Codex forbidden rule and stays idempotent', async () => {
    const { project, homes, writer } = await setup();
    const compile = () =>
      compileSafetyPolicy({
        agent: 'codex',
        policy: 'noGitPush',
        projectRoot: project,
        scope: 'project',
        homes,
      });
    const plan = await compile();

    expect(plan.target).toBe(path.join(project, '.codex', 'rules', 'skillops.rules'));
    expect(plan.nativeEntries).toEqual([
      'prefix_rule(pattern=["git", "push"], decision="forbidden")',
    ]);
    await applySafetyPolicies(writer, [plan]);
    await applySafetyPolicies(writer, [await compile()]);

    expect(await fs.readFile(plan.target as string, 'utf8')).toBe(
      '# SkillOps managed restrictions\nprefix_rule(pattern=["git", "push"], decision="forbidden")\n',
    );
  });

  it('adds Claude deny entries while keeping existing settings', async () => {
    const { project, homes, writer } = await setup();
    const settings = path.join(project, '.claude', 'settings.local.json');
    await fs.mkdir(path.dirname(settings), { recursive: true });
    await fs.writeFile(
      settings,
      JSON.stringify({ model: 'opus', permissions: { deny: ['Read(.env)'] } }),
    );
    await fs.writeFile(path.join(project, 'secret.txt'), 'x');

    const plan = await compileSafetyPolicy({
      agent: 'claude',
      policy: 'sensitiveFiles',
      projectRoot: project,
      scope: 'project',
      values: ['secret.txt'],
      homes,
    });
    await applySafetyPolicies(writer, [plan]);

    expect(JSON.parse(await fs.readFile(settings, 'utf8'))).toEqual({
      model: 'opus',
      permissions: {
        deny: ['Read(.env)', 'Read(./secret.txt)', 'Edit(./secret.txt)', 'Write(./secret.txt)'],
      },
    });
    expect(plan.requiresNewSession).toBe(false);
  });

  it('writes Gemini user policies and refuses Gemini project scope', async () => {
    const { homes } = await setup();
    const user = await compileSafetyPolicy({
      agent: 'gemini',
      policy: 'customRestriction',
      scope: 'user',
      values: ['npm publish'],
      homes,
    });
    expect(user.nativeEntries).toEqual([
      '[[rule]]\ntoolName = "run_shell_command"\ncommandPrefix = "npm publish"\ndecision = "deny"\npriority = 900',
    ]);
    const project = await compileSafetyPolicy({
      agent: 'gemini',
      policy: 'noGitPush',
      projectRoot: '/tmp',
      scope: 'project',
      homes,
    });
    expect(project.enforced).toBe(false);
    expect(project.boundary).toBe('Gemini workspace policy files are disabled; choose user scope.');
  });

  it('refuses paths outside the project and unsafe custom commands', async () => {
    const { project, homes } = await setup();
    const outside = await createRoot();
    await fs.symlink(outside, path.join(project, 'link'));
    const base = {
      agent: 'claude' as const,
      projectRoot: project,
      scope: 'project' as const,
      homes,
    };

    await expect(
      compileSafetyPolicy({ ...base, policy: 'protectedFiles', values: ['../x'] }),
    ).rejects.toThrow('Protected paths must stay inside the current project.');
    await expect(
      compileSafetyPolicy({ ...base, policy: 'protectedFiles', values: ['link/file'] }),
    ).rejects.toThrow('A protected path resolves outside the current project.');
    await expect(
      compileSafetyPolicy({ ...base, policy: 'customRestriction', values: ['rm -rf /; echo'] }),
    ).rejects.toThrow('without shell operators');
  });

  it('stops when the target changed after review', async () => {
    const { project, homes, writer } = await setup();
    const plan = await compileSafetyPolicy({
      agent: 'codex',
      policy: 'noGitPush',
      projectRoot: project,
      scope: 'project',
      homes,
    });
    await fs.mkdir(path.dirname(plan.target as string), { recursive: true });
    await fs.writeFile(plan.target as string, 'edited elsewhere\n');

    await expect(applySafetyPolicies(writer, [plan])).rejects.toThrow('changed after review began');
  });
});

describe('prompt reduction', () => {
  it('allows only curated routine commands', () => {
    expect(validateRoutineCommand('  git   status ')).toBe('git status');
    expect(validateRoutineCommand('npm run test')).toBe('npm run test');
    expect(() => validateRoutineCommand('git push')).toThrow('consequential');
    expect(() => validateRoutineCommand('git status | cat')).toThrow('Shell operators');
    expect(() => validateRoutineCommand('npm publish')).toThrow('Only recognized');
  });

  it('adds a Claude allow entry', async () => {
    const { project, homes, writer } = await setup();
    const plan = await planPromptReduction({
      agent: 'claude',
      command: 'npm test',
      projectRoot: project,
      scope: 'project',
      homes,
    });
    await applyPromptReductions(writer, [plan]);
    expect(JSON.parse(await fs.readFile(plan.target as string, 'utf8'))).toEqual({
      permissions: { allow: ['Bash(npm test:*)'] },
    });
  });
});

describe('default model and revert', () => {
  it('edits native model keys and reverts the whole operation', async () => {
    const { project, homes, writer } = await setup();
    const codexConfig = path.join(homes.codexHome, 'config.toml');
    await fs.mkdir(homes.codexHome, { recursive: true });
    await fs.writeFile(codexConfig, 'model = "old"\n[profiles.x]\nmodel = "keep"\n');

    const plans = await planDefaultModel({
      agents: ['codex', 'gemini'],
      value: 'gpt-5.5',
      projectRoot: project,
      scope: 'user',
      homes,
    });
    await applyDefaultModel(writer, plans);

    expect(await fs.readFile(codexConfig, 'utf8')).toBe(
      'model = "gpt-5.5"\n[profiles.x]\nmodel = "keep"\n',
    );
    const gemini = path.join(homes.geminiHome, 'settings.json');
    expect(JSON.parse(await fs.readFile(gemini, 'utf8'))).toEqual({ model: { name: 'gpt-5.5' } });

    const [operation] = await writer.revertibleOperations();
    expect(operation?.targets).toHaveLength(2);
    await writer.revert(operation as never);

    expect(await fs.readFile(codexConfig, 'utf8')).toBe(
      'model = "old"\n[profiles.x]\nmodel = "keep"\n',
    );
    await expect(fs.access(gemini)).rejects.toThrow();
    expect(await writer.revertibleOperations()).toEqual([]);
  });

  it('does not revert a file edited after the SkillOps change', async () => {
    const { homes, writer } = await setup();
    const plans = await planDefaultModel({
      agents: ['claude'],
      value: 'opus',
      scope: 'user',
      homes,
    });
    await applyDefaultModel(writer, plans);
    await fs.writeFile(path.join(homes.claudeHome, 'settings.json'), '{}\n');

    expect(await writer.revertibleOperations()).toEqual([]);
  });

  it('keeps unrelated JSON and TOML content', () => {
    expect(setTomlModel('', 'm')).toBe('model = "m"\n');
    expect(setJsonModel('{"a":1}', 'm', false)).toBe('{\n  "a": 1,\n  "model": "m"\n}\n');
    expect(() => addClaudePermissions('[]', 'deny', ['x'])).toThrow('not a JSON object');
  });
});

describe('agent discovery', () => {
  it('summarizes native configuration without running real agents', async () => {
    const { project, homes } = await setup();
    await fs.mkdir(homes.claudeHome, { recursive: true });
    await fs.writeFile(
      path.join(homes.claudeHome, 'settings.json'),
      JSON.stringify({ permissions: { deny: ['Bash(git push:*)'] }, hooks: {} }),
    );
    await fs.writeFile(path.join(project, 'CLAUDE.md'), '# Notes');

    const overviews = await discoverAgentConfiguration(homes, project, {
      locate: async (command) => (command === 'claude' ? '/bin/claude' : undefined),
      probe: async () => ({ version: '2.1.0 (Claude Code)' }),
    });
    const claude = overviews.find((overview) => overview.agent === 'claude');

    expect(claude).toMatchObject({
      availability: 'available',
      version: '2.1.0 (Claude Code)',
      categorySummary: 'hooks configured · permissions/policies configured · instructions',
      protectionSummary: 'Native restriction rules detected; scope and overrides need review',
    });
    expect(overviews.find((overview) => overview.agent === 'codex')?.availability).toBe(
      'notInstalled',
    );

    const view = toAgentSettingsViewModel(overviews, 'claude', path.dirname(homes.claudeHome));
    expect(view.rows.map((row) => row.status)).toEqual([
      'Not installed',
      'Available',
      'Not installed',
    ]);
    expect(view.details?.heading).toBe('Claude Code — Available (2.1.0 (Claude Code))');
    expect(view.details?.sources[0]).toEqual({
      scope: 'User settings',
      path: '~/.claude/settings.json',
      summary: expect.stringMatching(/bytes$/),
    });
    expect(view.details?.canOpenSource).toBe(true);
  });

  it('follows CODEX_HOME and CLAUDE_CONFIG_DIR when settings keep their defaults', () => {
    const homes = agentHomes(
      {
        codexHomePath: '~/.codex',
        claudeHomePath: '~/.claude',
        geminiHomePath: '~/.gemini',
      } as never,
      { CODEX_HOME: '/opt/codex', CLAUDE_CONFIG_DIR: '/opt/claude' },
    );
    expect(homes.codexHome).toBe('/opt/codex');
    expect(homes.claudeHome).toBe('/opt/claude');
  });
});
