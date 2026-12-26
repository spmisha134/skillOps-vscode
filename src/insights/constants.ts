export const INSIGHTS_CONFIG = {
  section: 'skillops.insights',
  keys: {
    codexHome: 'codexHome',
    claudeHome: 'claudeHome',
    geminiHome: 'geminiHome',
    maxSessionsToScan: 'maxSessionsToScan',
    autoRefreshEnabled: 'autoRefreshEnabled',
    refreshIntervalSeconds: 'refreshIntervalSeconds',
    completedRunQuietPeriodSeconds: 'completedRunQuietPeriodSeconds',
    fallbackCompletedRunQuietPeriodSeconds: 'fallbackCompletedRunQuietPeriodSeconds',
    largeOutputWarningBytes: 'largeOutputWarningBytes',
    highOutputWarningBytes: 'highOutputWarningBytes',
    manySearchesThreshold: 'manySearchesThreshold',
    showStatusBarWidget: 'showStatusBarWidget',
    enableSuggestions: 'enableSuggestions',
  },
  defaults: {
    codexHome: '~/.codex',
    claudeHome: '~/.claude',
    geminiHome: '~/.gemini',
    maxSessionsToScan: 250,
    autoRefreshEnabled: false,
    refreshIntervalSeconds: 10,
    completedRunQuietPeriodSeconds: 30,
    fallbackCompletedRunQuietPeriodSeconds: 120,
    largeOutputWarningBytes: 50_000,
    highOutputWarningBytes: 250_000,
    manySearchesThreshold: 10,
    showStatusBarWidget: true,
    enableSuggestions: true,
  },
  minimumRefreshIntervalSeconds: 5,
} as const;

export const CODEX_PATHS = {
  skills: ['.agents', 'skills'],
  sessionsDirectory: 'sessions',
  jsonlExtension: '.jsonl',
} as const;

export const PLATFORM_SKILL_PATHS = {
  codex: ['.agents', 'skills'],
  claude: ['.claude', 'skills'],
  gemini: ['.gemini', 'skills'],
} as const;

export const CODEX_EVENTS = {
  tokenCount: 'token_count',
  userMessage: 'user_message',
  userRole: 'user',
  skillStart: '<skill>',
  skillEnd: '</skill>',
} as const;

export const TOKEN_SCHEMA = {
  containers: [
    'token_count',
    'tokenCount',
    'usage',
    'info',
    'total_token_usage',
    'totalTokenUsage',
    'last_token_usage',
    'lastTokenUsage',
    'rate_limits',
    'rateLimits',
    'primary',
    'secondary',
  ],
  rateLimitContainers: ['rate_limits', 'rateLimits'],
  input: ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens'],
  output: ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens'],
  cachedInput: [
    'cached_input_tokens',
    'cachedInputTokens',
    'cache_read_input_tokens',
    'cacheReadInputTokens',
  ],
  reasoningOutput: [
    'reasoning_output_tokens',
    'reasoningOutputTokens',
    'reasoning_tokens',
    'reasoningTokens',
  ],
  total: ['total_tokens', 'totalTokens', 'total_token_count', 'totalTokenCount'],
  rateLimitPercent: [
    'rate_limit_used_percent',
    'rateLimitUsedPercent',
    'used_percent',
    'usedPercent',
    'percent_used',
    'percentUsed',
  ],
  rateLimitReset: ['rate_limit_reset_at', 'rateLimitResetAt', 'reset_at', 'resetAt'],
  cacheCreationInput: [
    'cache_creation_input_tokens',
    'cacheCreationInputTokens',
    'cache_write_input_tokens',
    'cacheWriteInputTokens',
  ],
  rateLimitRemaining: ['remaining_tokens', 'remainingTokens', 'remaining'],
  rateLimitLimit: ['limit_tokens', 'limitTokens', 'limit'],
  contextWindow: ['model_context_window', 'modelContextWindow'],
  cumulative: ['total_token_usage', 'totalTokenUsage'],
  lastTurn: ['last_token_usage', 'lastTokenUsage'],
  model: ['model', 'model_name', 'modelName'],
  duration: ['duration_ms', 'durationMs'],
  turns: ['num_turns', 'numTurns'],
} as const;

export const INSIGHTS_THRESHOLDS = {
  rateLimitWarningPercent: 80,
} as const;

export const INSIGHTS_WARNING_PREFIX = {
  noTokenUsage: 'No token usage event',
  largeSession: 'Session log is large',
  veryLargeSession: 'Session log is very large',
  highSearchActivity: 'High repository/search activity',
  highRateLimit: 'Rate limit usage is high',
} as const;

export const INSIGHTS_MESSAGES = {
  noTokenUsage: `${INSIGHTS_WARNING_PREFIX.noTokenUsage} found in this session.`,
  largeSession: (sizeBytes: number) =>
    `${INSIGHTS_WARNING_PREFIX.largeSession} (${sizeBytes} bytes).`,
  veryLargeSession: (sizeBytes: number) =>
    `${INSIGHTS_WARNING_PREFIX.veryLargeSession} (${sizeBytes} bytes).`,
  highSearchActivity: (searchCount: number) =>
    `${INSIGHTS_WARNING_PREFIX.highSearchActivity} detected (${searchCount} searches).`,
  highRateLimit: (usedPercent: number) =>
    `${INSIGHTS_WARNING_PREFIX.highRateLimit} (${usedPercent.toFixed(1)}%).`,
  noProjectSessions: (platform: string) => `No ${platform} sessions were found for this project.`,
} as const;

export const INSIGHTS_WEBVIEW = {
  viewType: 'skillops.runInsights',
  title: 'SkillOps Run Insights',
  distributionDirectory: ['dist', 'webview'],
  templateFile: 'run-insights.html',
  stylesheetFile: 'run-insights.css',
  scriptFile: 'run-insights.js',
  placeholders: {
    cspSource: '{{CSP_SOURCE}}',
    nonce: '{{NONCE}}',
    stylesheetUri: '{{STYLESHEET_URI}}',
    scriptUri: '{{SCRIPT_URI}}',
    iconUri: '{{ICON_URI}}',
    darkIconUri: '{{DARK_ICON_URI}}',
  },
} as const;

export const INSIGHTS_LIMITS = {
  /** Transcripts parsed at the same time; bounds memory on large scan limits. */
  parseConcurrency: 4,
} as const;
