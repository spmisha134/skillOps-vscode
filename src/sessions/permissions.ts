/** How much a launched Codex session may do; RESTORE keeps what the session or config already has. */
export type CodexPermissionMode =
  'restore' | 'askWhenNeeded' | 'autoReview' | 'readOnly' | 'fullAccess';

/** How much a launched Claude Code session may do; RESTORE keeps what the session or config already has. */
export type ClaudePermissionMode =
  | 'restore'
  | 'manual'
  | 'autoReview'
  | 'acceptEdits'
  | 'plan'
  | 'denyPrompts'
  | 'bypassPermissions';

export interface PermissionOption<TMode extends string> {
  readonly mode: TMode;
  readonly label: string;
  readonly description: string;
}

const CODEX_ARGUMENTS: Readonly<Record<CodexPermissionMode, string>> = {
  restore: '',
  askWhenNeeded: ' --sandbox workspace-write --ask-for-approval on-request',
  autoReview: ' --approve-for-me',
  readOnly: ' --sandbox read-only --ask-for-approval on-request',
  fullAccess: ' --dangerously-bypass-approvals-and-sandbox',
};

const CLAUDE_ARGUMENTS: Readonly<Record<ClaudePermissionMode, string>> = {
  restore: '',
  manual: ' --permission-mode manual',
  autoReview: ' --permission-mode auto',
  acceptEdits: ' --permission-mode acceptEdits',
  plan: ' --permission-mode plan',
  denyPrompts: ' --permission-mode dontAsk',
  bypassPermissions: ' --dangerously-skip-permissions',
};

export const codexPermissionArguments = (mode: CodexPermissionMode): string =>
  CODEX_ARGUMENTS[mode];
export const claudePermissionArguments = (mode: ClaudePermissionMode): string =>
  CLAUDE_ARGUMENTS[mode];

const CODEX_OPTIONS: readonly PermissionOption<CodexPermissionMode>[] = [
  {
    mode: 'restore',
    label: 'Continue with saved settings',
    description: 'Restore the approval and sandbox settings saved with this Codex session.',
  },
  {
    mode: 'askWhenNeeded',
    label: 'Edit project; ask for extra access',
    description:
      'Allow edits and commands inside the project. Ask you before accessing anything outside the project or other restricted resources.',
  },
  {
    mode: 'autoReview',
    label: 'Edit project; review extra access automatically',
    description:
      'Allow work inside the project. A separate reviewer automatically approves or denies requests for broader access instead of asking you.',
  },
  {
    mode: 'readOnly',
    label: 'Inspect only; do not edit project',
    description:
      'Allow Codex to read and analyze the project, but prevent it from changing project files.',
  },
  {
    mode: 'fullAccess',
    label: 'Unrestricted access; no confirmations (dangerous)',
    description:
      'Remove the local sandbox and skip approval prompts. Use only inside an isolated container or virtual machine.',
  },
];

const CLAUDE_OPTIONS: readonly PermissionOption<ClaudePermissionMode>[] = [
  {
    mode: 'restore',
    label: 'Continue with saved settings',
    description: 'Restore the permission mode saved with this Claude Code session.',
  },
  {
    mode: 'manual',
    label: 'Ask before edits and commands',
    description: 'Ask you before most file changes, shell commands, and network requests.',
  },
  {
    mode: 'autoReview',
    label: 'Review edits and commands automatically',
    description:
      "Use Claude's background safety classifier to approve or deny actions instead of showing routine permission prompts.",
  },
  {
    mode: 'acceptEdits',
    label: 'Allow project file edits automatically',
    description:
      'Allow file edits and common file operations inside the project without asking. Other commands may still require approval.',
  },
  {
    mode: 'plan',
    label: 'Plan and inspect; do not edit project',
    description: 'Let Claude read the project and propose a plan without changing source files.',
  },
  {
    mode: 'denyPrompts',
    label: 'Block anything requiring approval',
    description:
      'Continue unattended, but automatically block every action that would normally ask you for permission.',
  },
  {
    mode: 'bypassPermissions',
    label: 'Skip all permission checks (dangerous)',
    description:
      'Run without permission checks. Use only inside an isolated container or virtual machine with no sensitive access.',
  },
];

const withNewSessionDefault = <TMode extends string>(
  options: readonly PermissionOption<TMode>[],
  defaultMode: TMode,
  label: string,
  description: string,
): readonly PermissionOption<TMode>[] => [
  { mode: defaultMode, label, description },
  ...options.filter((option) => option.mode !== defaultMode),
];

/** Options for resuming or forking an existing session. */
export const codexPermissionOptions = CODEX_OPTIONS;
export const claudePermissionOptions = CLAUDE_OPTIONS;

/** Options for starting a new session; the first option uses the agent's own defaults. */
export const codexNewSessionPermissionOptions = withNewSessionDefault(
  CODEX_OPTIONS,
  'restore',
  'Use Codex defaults',
  'Start with the approval and sandbox settings from your Codex configuration.',
);
export const claudeNewSessionPermissionOptions = withNewSessionDefault(
  CLAUDE_OPTIONS,
  'restore',
  'Use Claude defaults',
  'Start with the default permission mode from your Claude Code configuration.',
);

export const isCodexPermissionMode = (value: unknown): value is CodexPermissionMode =>
  typeof value === 'string' && value in CODEX_ARGUMENTS;
export const isClaudePermissionMode = (value: unknown): value is ClaudePermissionMode =>
  typeof value === 'string' && value in CLAUDE_ARGUMENTS;
