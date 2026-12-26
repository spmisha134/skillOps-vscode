export type AgentKind = 'codex' | 'claude' | 'gemini';
export type ConfigScope = 'user' | 'project';
export type EnforcementLevel = 'enforced' | 'unsupported';
export type AgentAvailability = 'available' | 'notInstalled' | 'unavailable';

export const AGENTS: Readonly<Record<AgentKind, { displayName: string; command: string }>> = {
  codex: { displayName: 'Codex CLI', command: 'codex' },
  claude: { displayName: 'Claude Code', command: 'claude' },
  gemini: { displayName: 'Gemini CLI', command: 'gemini' },
};

export const SCOPE_LABELS: Readonly<Record<ConfigScope, string>> = {
  project: 'Current project',
  user: 'User settings',
};

/** Where each agent's user-level configuration lives (resolved, absolute). */
export interface AgentHomes {
  readonly codexHome: string;
  readonly claudeHome: string;
  readonly geminiHome: string;
}

export interface ConfigSource {
  readonly path: string;
  readonly scope: ConfigScope;
  readonly exists: boolean;
  readonly readable: boolean;
  readonly summary: string;
}

export interface AgentOverview {
  readonly agent: AgentKind;
  readonly availability: AgentAvailability;
  readonly version?: string;
  readonly executable?: string;
  readonly sources: readonly ConfigSource[];
  readonly categorySummary: string;
  readonly protectionSummary: string;
  readonly warnings: readonly string[];
}
