import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { addClaudePermissions, appendEntries } from './configEdits';
import { MISSING, readBytes, readFingerprint } from './fingerprint';
import { AGENTS, type AgentHomes, type AgentKind, type ConfigScope } from './models';
import type { SafeConfigurationWriter } from './safeConfigurationWriter';

export type SafetyPolicy =
  | 'noGitPush'
  | 'noDestructiveGit'
  | 'protectedFiles'
  | 'protectedDirectories'
  | 'sensitiveFiles'
  | 'customRestriction';

export const SAFETY_POLICIES: Readonly<
  Record<
    SafetyPolicy,
    { title: string; explanation: string; needsPath?: boolean; needsCommand?: boolean }
  >
> = {
  noGitPush: { title: 'No Git Push', explanation: 'Block matching git push commands.' },
  noDestructiveGit: {
    title: 'No Destructive Git',
    explanation: 'Block selected commands such as git reset --hard, git clean, and git restore.',
  },
  protectedFiles: {
    title: 'Protected Files',
    explanation: 'Block edits and writes to the selected files.',
    needsPath: true,
  },
  protectedDirectories: {
    title: 'Protected Directories',
    explanation: 'Block edits and writes inside the selected directories.',
    needsPath: true,
  },
  sensitiveFiles: {
    title: 'Sensitive Files',
    explanation: 'Block reads, edits, and writes to the selected files.',
    needsPath: true,
  },
  customRestriction: {
    title: 'Custom Restriction',
    explanation: 'Block a command by its starting words, such as npm publish.',
    needsCommand: true,
  },
};

export interface SafetyPolicyPlan {
  readonly agent: AgentKind;
  readonly policy: SafetyPolicy;
  readonly target?: string;
  readonly nativeEntries: readonly string[];
  readonly enforced: boolean;
  readonly scope: ConfigScope;
  readonly boundary: string;
  readonly paths: readonly string[];
  readonly commandPrefixes: readonly string[];
  readonly targetFingerprint: string;
  readonly requiresNewSession: boolean;
}

const UNSAFE_COMMAND = /[;&|><`$\n\r*?]/;
const quote = (value: string) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** Scopes each agent can enforce a policy at; path policies are Claude project-only. */
export const supportedScopes = (
  agent: AgentKind,
  policy: SafetyPolicy,
  hasProject: boolean,
): readonly ConfigScope[] => {
  if (SAFETY_POLICIES[policy].needsPath) {
    return agent === 'claude' && hasProject ? ['project'] : [];
  }
  return agent === 'gemini' || !hasProject ? ['user'] : ['project', 'user'];
};

const isInside = (root: string, candidate: string): boolean => {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

const nearestExisting = async (candidate: string): Promise<string | undefined> => {
  let cursor: string | undefined = candidate;
  while (cursor !== undefined) {
    if (await fs.lstat(cursor).catch(() => undefined)) return cursor;
    const parent = path.dirname(cursor);
    cursor = parent === cursor ? undefined : parent;
  }
  return undefined;
};

export const policyTarget = (
  agent: AgentKind,
  scope: ConfigScope,
  homes: AgentHomes,
  projectRoot: string | undefined,
): string | undefined => {
  const project = scope === 'project';
  switch (agent) {
    case 'codex':
      return project
        ? projectRoot && path.join(projectRoot, '.codex', 'rules', 'skillops.rules')
        : path.join(homes.codexHome, 'rules', 'skillops.rules');
    case 'claude':
      return project
        ? projectRoot && path.join(projectRoot, '.claude', 'settings.local.json')
        : path.join(homes.claudeHome, 'settings.json');
    case 'gemini':
      return project ? undefined : path.join(homes.geminiHome, 'policies', 'skillops.toml');
  }
};

const compileEntries = (
  agent: AgentKind,
  policy: SafetyPolicy,
  values: readonly string[],
  prefixes: readonly string[],
): string[] => {
  if (SAFETY_POLICIES[policy].needsPath) {
    return values.flatMap((raw) => {
      const suffix = policy === 'protectedDirectories' ? '/**' : '';
      const normalized = raw.replaceAll('\\', '/').replaceAll(':', '\\:');
      const escaped = `${normalized.startsWith('/') ? normalized : `./${normalized}`}${suffix}`;
      return [
        ...(policy === 'sensitiveFiles' ? [`Read(${escaped})`] : []),
        `Edit(${escaped})`,
        `Write(${escaped})`,
      ];
    });
  }
  switch (agent) {
    case 'claude':
      return prefixes.map((prefix) => `Bash(${prefix}:*)`);
    case 'codex':
      return prefixes.map(
        (prefix) =>
          `prefix_rule(pattern=[${prefix.split(' ').map(quote).join(', ')}], decision="forbidden")`,
      );
    case 'gemini':
      return prefixes.map(
        (prefix) =>
          `[[rule]]\ntoolName = "run_shell_command"\ncommandPrefix = ${quote(prefix)}\ndecision = "deny"\npriority = 900`,
      );
  }
};

/** Turns a chosen safety rule into exact native entries, matching the IntelliJ plugin. */
export const compileSafetyPolicy = async (input: {
  readonly agent: AgentKind;
  readonly policy: SafetyPolicy;
  readonly projectRoot?: string;
  readonly scope: ConfigScope;
  readonly values?: readonly string[];
  readonly homes: AgentHomes;
}): Promise<SafetyPolicyPlan> => {
  const { agent, policy, projectRoot, scope, homes } = input;
  const definition = SAFETY_POLICIES[policy];
  const values = [...new Set((input.values ?? []).map((value) => value.trim()).filter(Boolean))];
  let relativePaths: string[] = [];
  if (definition.needsPath) {
    if (!values.length) throw new Error('Choose at least one protected path.');
    if (scope !== 'project') {
      throw new Error('File and directory policies are available at current-project scope only.');
    }
    if (!projectRoot) throw new Error('Path protection requires an open project.');
    const root = await fs.realpath(projectRoot);
    relativePaths = await Promise.all(
      values.map(async (raw) => {
        const candidate = path.resolve(root, raw);
        if (!isInside(root, candidate)) {
          throw new Error('Protected paths must stay inside the current project.');
        }
        const existing = await nearestExisting(candidate);
        const real = existing ? await fs.realpath(existing) : undefined;
        if (real === undefined || !isInside(root, real)) {
          throw new Error('A protected path resolves outside the current project.');
        }
        return path.relative(root, candidate).split(path.sep).join('/');
      }),
    );
  }
  if (definition.needsCommand) {
    if (values.length !== 1)
      throw new Error('Enter one exact command prefix for a custom restriction.');
    const command = values[0] as string;
    if (command.length > 240 || UNSAFE_COMMAND.test(command)) {
      throw new Error(
        'Use one literal command prefix without shell operators, expansions, or wildcards.',
      );
    }
  }
  const target = policyTarget(agent, scope, homes, projectRoot);
  const supported =
    target !== undefined &&
    supportedScopes(agent, policy, projectRoot !== undefined).includes(scope);
  const commandPrefixes =
    policy === 'noGitPush'
      ? ['git push']
      : policy === 'noDestructiveGit'
        ? ['git push --force', 'git reset --hard', 'git clean', 'git checkout --', 'git restore']
        : policy === 'customRestriction'
          ? values
          : [];
  const name = AGENTS[agent].displayName;
  const boundary = !supported
    ? definition.needsPath
      ? `${name} has no safe native mapping for this path restriction at the selected scope.`
      : scope === 'project' && agent === 'gemini'
        ? 'Gemini workspace policy files are disabled; choose user scope.'
        : 'No safe native mapping is available.'
    : definition.needsPath
      ? 'Covers Claude’s file tools. Shell commands and MCP tools can still access these paths.'
      : agent === 'codex'
        ? 'Covers matching Codex commands that request execution outside the sandbox.'
        : agent === 'gemini'
          ? 'Covers Gemini’s shell tool in supported policy modes. Administrator rules take precedence.'
          : 'Covers matching calls to Claude’s Bash tool.';
  return {
    agent,
    policy,
    target: supported ? target : undefined,
    nativeEntries: supported
      ? compileEntries(
          agent,
          policy,
          relativePaths.length ? relativePaths : values,
          commandPrefixes,
        )
      : [],
    enforced: supported,
    scope,
    boundary,
    paths: relativePaths,
    commandPrefixes,
    targetFingerprint: supported && target ? await readFingerprint(target) : MISSING,
    requiresNewSession: agent !== 'claude',
  };
};

interface PlannedChange {
  readonly target: string;
  readonly original: Buffer | undefined;
  readonly current: string;
  readonly updated: string;
  readonly fingerprint: string;
}

/**
 * Applies reviewed changes. Each target must still match the fingerprint taken at review,
 * and a failure part-way restores the files already written.
 */
export const applyPlannedChanges = async (
  writer: SafeConfigurationWriter,
  plans: readonly { target: string; fingerprint: string; update: (current: string) => string }[],
): Promise<void> => {
  const changes: PlannedChange[] = await Promise.all(
    plans.map(async (plan) => {
      if ((await readFingerprint(plan.target)) !== plan.fingerprint) {
        throw new Error(
          `${path.basename(plan.target)} changed after review began. Refresh and prepare the change again.`,
        );
      }
      const original = await readBytes(plan.target);
      const current = original?.toString('utf8') ?? '';
      return {
        target: plan.target,
        original,
        current,
        updated: plan.update(current),
        fingerprint: plan.fingerprint,
      };
    }),
  );
  const operationId = randomUUID();
  const written: PlannedChange[] = [];
  try {
    for (const change of changes) {
      if (change.updated === change.current) continue;
      if ((await readFingerprint(change.target)) !== change.fingerprint) {
        throw new Error(
          `${path.basename(change.target)} changed while applying. The operation was stopped.`,
        );
      }
      await writer.write(change.target, change.updated, operationId);
      written.push(change);
    }
  } catch (error) {
    for (const change of [...written].reverse()) {
      await writer.restore(change.target, change.original).catch(() => undefined);
    }
    throw error;
  }
};

export const applySafetyPolicies = (
  writer: SafeConfigurationWriter,
  plans: readonly SafetyPolicyPlan[],
): Promise<void> =>
  applyPlannedChanges(
    writer,
    plans
      .filter((plan) => plan.enforced && plan.target !== undefined)
      .map((plan) => ({
        target: plan.target as string,
        fingerprint: plan.targetFingerprint,
        update: (current: string) =>
          plan.agent === 'claude'
            ? addClaudePermissions(current, 'deny', plan.nativeEntries)
            : appendEntries(current, 'SkillOps managed restrictions', plan.nativeEntries),
      })),
  );
