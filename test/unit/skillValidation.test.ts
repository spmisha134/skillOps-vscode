import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { planSkillGeneration } from '../../src/skills/generation/skillGenerator';
import type { SkillPlatform } from '../../src/skills/models/skill';
import {
  enclosingSkill,
  skillDirectories,
  validateSkill,
} from '../../src/skills/validation/skillValidator';
import {
  noSkillsMessage,
  summarizeValidation,
} from '../../src/skills/validation/validationSummary';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-validate-'));
  roots.push(root);
  return root;
};

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

const writeFiles = async (directory: string, files: Readonly<Record<string, string>>) => {
  await Promise.all(
    Object.entries(files).map(async ([file, content]) => {
      await fs.mkdir(path.dirname(path.join(directory, file)), { recursive: true });
      await fs.writeFile(path.join(directory, file), content);
    }),
  );
};

const PROJECT_DIRECTORIES: Readonly<Record<SkillPlatform, string>> = {
  codex: '.agents',
  claude: '.claude',
  gemini: '.gemini',
};

const writeGenerated = async (projectRoot: string, platform: SkillPlatform, name: string) => {
  const plan = planSkillGeneration(platform, {
    name,
    description: 'Review Kafka changes.',
    createScriptsDirectory: false,
    createAssetsDirectory: false,
  });
  const directory = path.join(projectRoot, PROJECT_DIRECTORIES[platform], 'skills', name);
  await writeFiles(
    directory,
    Object.fromEntries(
      plan.entries.flatMap((entry) =>
        entry.kind === 'file' ? [[entry.relativePath, entry.content]] : [],
      ),
    ),
  );
  return directory;
};

describe('skill validation', () => {
  it.each(['codex', 'claude', 'gemini'] as const)(
    'passes a freshly created %s skill',
    async (platform) => {
      const projectRoot = await createRoot();
      const skillDirectory = await writeGenerated(projectRoot, platform, 'kafka-review');

      const result = await validateSkill({ projectRoot, skillDirectory, platform });

      expect(result.issues).toEqual([]);
    },
  );

  it('requires agents/openai.yaml only for Codex', async () => {
    const projectRoot = await createRoot();
    const claudeSkill = await writeGenerated(projectRoot, 'claude', 'kafka-review');
    await fs.rm(path.join(claudeSkill, 'agents'), { recursive: true, force: true });
    const codexSkill = await writeGenerated(projectRoot, 'codex', 'kafka-review');
    await fs.rm(path.join(codexSkill, 'agents', 'openai.yaml'));

    const claude = await validateSkill({
      projectRoot,
      skillDirectory: claudeSkill,
      platform: 'claude',
    });
    const codex = await validateSkill({
      projectRoot,
      skillDirectory: codexSkill,
      platform: 'codex',
    });

    expect(claude.issues).toEqual([]);
    expect(codex.issues.map((issue) => issue.message)).toEqual(['agents/openai.yaml is required.']);
  });

  it('checks the skill location against the provider folder', async () => {
    const projectRoot = await createRoot();
    const codexSkill = await writeGenerated(projectRoot, 'codex', 'kafka-review');

    const result = await validateSkill({
      projectRoot,
      skillDirectory: codexSkill,
      platform: 'claude',
    });

    expect(result.issues.map((issue) => issue.message)).toContain(
      'Skill folder must be under .claude/skills/.',
    );
  });

  it('reports broken skills with the IntelliJ messages', async () => {
    const projectRoot = await createRoot();
    const skillDirectory = path.join(projectRoot, '.gemini', 'skills', 'Bad Name');
    await writeFiles(skillDirectory, {
      'SKILL.md': `---\nname: bad\ndescription:\n---\n${'x'.repeat(1300)}`,
      'references/instructions.md': '',
      'references/validation.md': 'no checklist',
    });

    const { issues } = await validateSkill({ projectRoot, skillDirectory, platform: 'gemini' });

    expect(issues.map((issue) => `${issue.severity}: ${issue.message}`)).toEqual([
      'error: SKILL.md front matter must include a non-blank description.',
      'warning: SKILL.md is larger than expected.',
      'error: references/instructions.md must not be blank.',
      'error: references/validation.md must contain checklist items.',
      'error: references/examples.md is required.',
      'error: SKILL.md must require project instruction discovery for AGENTS.md, CLAUDE.md, and GEMINI.md variants.',
      'error: Skill folder name must be normalized and safe.',
    ]);
  });

  it('lists skills and finds the one a selected file belongs to', async () => {
    const projectRoot = await createRoot();
    const second = await writeGenerated(projectRoot, 'claude', 'zeta');
    const first = await writeGenerated(projectRoot, 'claude', 'alpha');

    expect(await skillDirectories(projectRoot, 'claude')).toEqual([first, second]);
    expect(await skillDirectories(projectRoot, 'gemini')).toEqual([]);
    expect(enclosingSkill(projectRoot, 'claude', path.join(first, 'references', 'x.md'))).toBe(
      first,
    );
    expect(enclosingSkill(projectRoot, 'claude', projectRoot)).toBeUndefined();
    expect(enclosingSkill(projectRoot, 'codex', first)).toBeUndefined();
  });

  it('summarizes results like the IntelliJ dialogs', () => {
    const result = (skillName: string, severity: 'error' | 'warning') => ({
      skillName,
      skillDirectory: `/p/${skillName}`,
      issues: [{ severity, message: `${severity} in ${skillName}` }],
    });

    expect(summarizeValidation('claude', [])).toEqual({
      severity: 'info',
      message: 'Claude skill validation passed.',
    });
    expect(summarizeValidation('codex', [result('a', 'error'), result('b', 'warning')])).toEqual({
      severity: 'error',
      message: 'Codex skill validation found errors:',
      detail: '- a: error in a',
    });
    expect(summarizeValidation('gemini', [result('a', 'warning')], true)).toEqual({
      severity: 'warning',
      message: 'Gemini skill created with warnings:',
      detail: '- warning in a',
    });
    expect(noSkillsMessage('claude', '/p/.claude/skills', '/p')).toBe(
      'No Claude skills found under .claude/skills/. Create one with SkillOps → Claude → Skills → Create Skill.',
    );
  });
});
