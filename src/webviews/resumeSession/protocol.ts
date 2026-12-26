export const scope = 'resumeSession' as const;

export type ResumeSessionPlatform = 'codex' | 'claude';

/** Resume continues a session where it was recorded; Fork copies it into this workspace. */
export type SessionOperation = 'resume' | 'fork';

/** Claude-only shortcuts that do not target a discovered session file. */
export type QuickActionId = 'continue' | 'picker' | 'named';

export interface QuickActionViewModel {
  readonly id: QuickActionId;
  readonly label: string;
  readonly description: string;
  readonly command: string;
  /** `named` needs a session name before the command can be completed. */
  readonly requiresName: boolean;
}

export interface PermissionOptionViewModel {
  readonly mode: string;
  readonly label: string;
  readonly description: string;
}

/** Where a session came from, when it was derived from another one. */
export interface SessionRelationViewModel {
  /** `fork`: recorded by the agent as a fork. `continued`: starts with another session's messages. */
  readonly kind: 'fork' | 'continued';
  readonly label: string;
  readonly sessionId: string;
}

export interface SessionViewModel {
  readonly sessionId: string;
  readonly shortId: string;
  readonly task: string;
  readonly updated: string;
  readonly skills: readonly string[];
  readonly tokens?: string;
  readonly workingDirectory: string;
  /** Folder name of the session's project, shown when forking from other projects. */
  readonly projectName: string;
  readonly modelName?: string;
  readonly relation?: SessionRelationViewModel;
  /** The exact command for the current model and access choices. */
  readonly command: string;
}

export interface SessionChoices {
  /** Blank means no `--model` override. */
  readonly modelName: string;
  readonly permissionMode: string;
}

export interface ResumeSessionViewModel {
  readonly platform: ResumeSessionPlatform;
  readonly operation: SessionOperation;
  readonly platformName: string;
  readonly workspaceName: string;
  /** Project a fork opens in. */
  readonly targetProject: string;
  readonly sessions: readonly SessionViewModel[];
  readonly quickActions: readonly QuickActionViewModel[];
  readonly modelSuggestions: readonly string[];
  readonly permissionOptions: readonly PermissionOptionViewModel[];
  readonly choices: SessionChoices;
  readonly warnings: readonly string[];
  readonly emptyMessage?: string;
}

export const RESUME_SESSION_MESSAGE = {
  ready: `${scope}/ready`,
  refresh: `${scope}/refresh`,
  loading: `${scope}/loading`,
  sessions: `${scope}/sessions`,
  choices: `${scope}/choices`,
  launch: `${scope}/launch`,
  quickAction: `${scope}/quickAction`,
  copySessionId: `${scope}/copySessionId`,
  error: `${scope}/error`,
} as const;

export type ResumeSessionWebviewMessage =
  | { readonly type: typeof RESUME_SESSION_MESSAGE.ready }
  | { readonly type: typeof RESUME_SESSION_MESSAGE.refresh }
  | { readonly type: typeof RESUME_SESSION_MESSAGE.choices; readonly choices: SessionChoices }
  | { readonly type: typeof RESUME_SESSION_MESSAGE.launch; readonly sessionId: string }
  | {
      readonly type: typeof RESUME_SESSION_MESSAGE.quickAction;
      readonly action: QuickActionId;
      readonly name?: string;
    }
  | { readonly type: typeof RESUME_SESSION_MESSAGE.copySessionId; readonly sessionId: string };

export type ResumeSessionExtensionMessage =
  | {
      readonly type: typeof RESUME_SESSION_MESSAGE.loading;
      readonly requestId: number;
      readonly platformName: string;
      readonly operation: SessionOperation;
    }
  | {
      readonly type: typeof RESUME_SESSION_MESSAGE.sessions;
      readonly requestId: number;
      readonly value: ResumeSessionViewModel;
    }
  | {
      readonly type: typeof RESUME_SESSION_MESSAGE.error;
      readonly requestId: number;
      readonly message: string;
    };
