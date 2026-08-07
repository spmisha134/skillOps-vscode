export const scope = 'resumeSession' as const;

export type ResumeSessionPlatform = 'codex' | 'claude';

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

export interface SessionViewModel {
  readonly sessionId: string;
  readonly shortId: string;
  readonly task: string;
  readonly updated: string;
  readonly skills: readonly string[];
  readonly tokens?: string;
  readonly workingDirectory: string;
  readonly resumeCommand: string;
}

export interface ResumeSessionViewModel {
  readonly platform: ResumeSessionPlatform;
  readonly platformName: string;
  readonly workspaceName: string;
  readonly sessions: readonly SessionViewModel[];
  readonly quickActions: readonly QuickActionViewModel[];
  readonly warnings: readonly string[];
  readonly emptyMessage?: string;
}

export const RESUME_SESSION_MESSAGE = {
  ready: `${scope}/ready`,
  refresh: `${scope}/refresh`,
  loading: `${scope}/loading`,
  sessions: `${scope}/sessions`,
  resume: `${scope}/resume`,
  quickAction: `${scope}/quickAction`,
  copySessionId: `${scope}/copySessionId`,
  error: `${scope}/error`,
} as const;

export type ResumeSessionWebviewMessage =
  | { readonly type: typeof RESUME_SESSION_MESSAGE.ready }
  | { readonly type: typeof RESUME_SESSION_MESSAGE.refresh }
  | { readonly type: typeof RESUME_SESSION_MESSAGE.resume; readonly sessionId: string }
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
