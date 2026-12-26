import type { AgentKind } from '../../agentConfig/models';

export type AgentSettingsAction = 'reducePrompts' | 'safetyRules' | 'defaultModel' | 'revert';

export interface AgentRowViewModel {
  readonly agent: AgentKind;
  readonly name: string;
  readonly status: string;
  readonly version: string;
  readonly configuration: string;
  readonly protection: string;
}

export interface AgentSourceViewModel {
  readonly scope: string;
  readonly path: string;
  readonly summary: string;
}

export interface AgentDetailsViewModel {
  readonly heading: string;
  readonly configuration: string;
  readonly restrictions: string;
  readonly sources: readonly AgentSourceViewModel[];
  readonly warnings: readonly string[];
  readonly canOpenSource: boolean;
}

export interface AgentSettingsViewModel {
  readonly rows: readonly AgentRowViewModel[];
  readonly selected?: AgentKind;
  readonly details?: AgentDetailsViewModel;
}

export const AGENT_SETTINGS_MESSAGE = {
  ready: 'agentSettings/ready',
  refresh: 'agentSettings/refresh',
  select: 'agentSettings/select',
  openSource: 'agentSettings/openSource',
  action: 'agentSettings/action',
  loading: 'agentSettings/loading',
  state: 'agentSettings/state',
  error: 'agentSettings/error',
} as const;

export type AgentSettingsWebviewMessage =
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.ready }
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.refresh }
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.select; readonly agent: AgentKind }
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.openSource }
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.action; readonly action: AgentSettingsAction };

export type AgentSettingsExtensionMessage =
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.loading }
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.state; readonly value: AgentSettingsViewModel }
  | { readonly type: typeof AGENT_SETTINGS_MESSAGE.error; readonly message: string };
