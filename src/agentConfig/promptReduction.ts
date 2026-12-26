import path from 'node:path';
import { addClaudePermissions, appendEntries } from './configEdits';
import { readFingerprint, MISSING } from './fingerprint';
import type { AgentHomes, AgentKind, ConfigScope } from './models';
import type { SafeConfigurationWriter } from './safeConfigurationWriter';
import { applyPlannedChanges } from './safetyPolicy';

export interface PromptReductionPlan {
  readonly agent: AgentKind;
  readonly command: string;
  readonly target?: string;
  readonly nativeEntry?: string;
  readonly enforced: boolean;
  readonly limitation: string;
  readonly requiresNewSession: boolean;
  readonly targetFingerprint: string;
}

const DANGEROUS = [
  'git push',
  'git reset',
  'git clean',
  'git rebase',
  'git branch -d',
  'git branch -D',
  'rm',
  'sudo',
  'curl',
  'wget',
  'nc',
  'ssh',
  'scp',
].map((command) => command.toLowerCase());
const UNSAFE = /[;&|><`$\n\r*?'"\\]/;
const ROUTINE_TOOLS = new Set([
  './gradlew',
  'gradlew',
  'mvn',
  'mvnw',
  './mvnw',
  'cargo',
  'go',
  'pytest',
  'ruff',
  'npm',
  'pnpm',
  'yarn',
  'bun',
  'make',
]);
const ROUTINE_OPERATIONS = new Set([
  'test',
  'tests',
  'lint',
  'check',
  'build',
  'verify',
  'compile',
  'typecheck',
  'format-check',
]);
const quote = (value: string) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

const isRoutine = (command: string): boolean => {
  const [executable, ...rest] = command.split(' ');
  if (executable === 'git') return ['status', 'diff', 'log', 'show'].includes(rest[0] ?? '');
  if (!executable || !ROUTINE_TOOLS.has(executable)) return false;
  const operation = rest[0] === 'run' ? rest[1] : rest[0];
  return operation !== undefined && ROUTINE_OPERATIONS.has(operation);
};

/** Only read-only Git and common test, lint, check, and build commands may be pre-approved. */
export const validateRoutineCommand = (command: string): string => {
  const value = command.trim().replace(/\s+/g, ' ');
  if (!value) throw new Error('Enter the exact routine command.');
  if (value.length > 240) throw new Error('The command is too long for a narrow rule.');
  if (UNSAFE.test(value)) {
    throw new Error(
      'Shell operators, quoting, and expansions are not supported; review one literal command at a time.',
    );
  }
  const lower = value.toLowerCase();
  if (DANGEROUS.some((danger) => lower === danger || lower.startsWith(`${danger} `))) {
    throw new Error('This operation is consequential and must remain blocked or approval-gated.');
  }
  if (!isRoutine(lower)) {
    throw new Error(
      'Only recognized read-only Git commands and common project test, lint, check, and build commands can be approved here.',
    );
  }
  return value;
};

export const planPromptReduction = async (input: {
  readonly agent: AgentKind;
  readonly command: string;
  readonly projectRoot?: string;
  readonly scope: ConfigScope;
  readonly homes: AgentHomes;
}): Promise<PromptReductionPlan> => {
  const { agent, projectRoot, scope, homes } = input;
  const command = validateRoutineCommand(input.command);
  const project = scope === 'project';
  const target =
    agent === 'codex'
      ? project
        ? projectRoot && path.join(projectRoot, '.codex', 'rules', 'skillops.rules')
        : path.join(homes.codexHome, 'rules', 'skillops.rules')
      : agent === 'claude'
        ? project
          ? projectRoot && path.join(projectRoot, '.claude', 'settings.local.json')
          : path.join(homes.claudeHome, 'settings.json')
        : project
          ? undefined
          : path.join(homes.geminiHome, 'policies', 'skillops.toml');
  if (!target) {
    return {
      agent,
      command,
      enforced: false,
      limitation:
        agent === 'gemini'
          ? 'Gemini workspace policy files are currently disabled; choose user scope.'
          : 'No open project path is available; choose user scope or open a project.',
      requiresNewSession: true,
      targetFingerprint: MISSING,
    };
  }
  const nativeEntry =
    agent === 'codex'
      ? `prefix_rule(pattern=[${command.split(' ').map(quote).join(', ')}], decision="allow")`
      : agent === 'claude'
        ? `Bash(${command}:*)`
        : `[[rule]]\ntoolName = "run_shell_command"\ncommandPrefix = ${quote(command)}\ndecision = "allow"\npriority = 100`;
  const limitation =
    agent === 'codex'
      ? 'Allows this token prefix when Codex requests execution outside its sandbox. Stricter rules still win, and Codex must restart to load rule files.'
      : agent === 'claude'
        ? 'Allows this Bash command prefix. Ask/deny rules, wrappers, or different command forms can still prompt or block; settings reload automatically.'
        : 'Allows this shell-command prefix in supported modes. Higher-priority admin policy and different tool calls can still ask or block.';
  return {
    agent,
    command,
    target,
    nativeEntry,
    enforced: true,
    limitation,
    requiresNewSession: agent !== 'claude',
    targetFingerprint: await readFingerprint(target),
  };
};

export const applyPromptReductions = (
  writer: SafeConfigurationWriter,
  plans: readonly PromptReductionPlan[],
): Promise<void> =>
  applyPlannedChanges(
    writer,
    plans
      .filter((plan) => plan.enforced && plan.target && plan.nativeEntry)
      .map((plan) => ({
        target: plan.target as string,
        fingerprint: plan.targetFingerprint,
        update: (current: string) =>
          plan.agent === 'claude'
            ? addClaudePermissions(current, 'allow', [plan.nativeEntry as string])
            : appendEntries(current, 'Managed by SkillOps: narrow routine-command approval', [
                plan.nativeEntry as string,
              ]),
      })),
  );
