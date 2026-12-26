import { execFile } from 'node:child_process';
import { constants, promises as fs } from 'node:fs';
import path from 'node:path';
import {
  AGENTS,
  type AgentHomes,
  type AgentKind,
  type AgentOverview,
  type ConfigScope,
  type ConfigSource,
} from './models';

const MAX_READ_BYTES = 1_048_576;
const VERSION_TIMEOUT_MS = 3_000;

/** Finds an executable on PATH without running a shell. */
export const locateExecutable = async (
  command: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string | undefined> => {
  const extensions =
    process.platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
  const candidates = (env.PATH ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .flatMap((directory) =>
      extensions.map((extension) => path.join(directory, command + extension)),
    );
  for (const candidate of candidates) {
    const stat = await fs.stat(candidate).catch(() => undefined);
    if (
      stat?.isFile() &&
      (await fs.access(candidate, constants.X_OK).then(
        () => true,
        () => false,
      ))
    ) {
      return candidate;
    }
  }
  return undefined;
};

/** Runs `<executable> --version` with a timeout; never through a shell. */
export const probeVersion = (executable: string): Promise<{ version?: string; warning?: string }> =>
  new Promise((resolve) => {
    execFile(
      executable,
      ['--version'],
      { timeout: VERSION_TIMEOUT_MS, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          const timedOut = (error as NodeJS.ErrnoException & { killed?: boolean }).killed;
          resolve({
            warning: timedOut
              ? 'Version check timed out'
              : typeof error.code === 'number'
                ? `Version command exited with ${error.code}`
                : undefined,
          });
          return;
        }
        resolve({ version: `${stdout}${stderr}`.trim().split(/\r?\n/)[0] || undefined });
      },
    );
  });

const filesIn = async (directory: string, scope: ConfigScope) => {
  const stat = await fs.lstat(directory).catch(() => undefined);
  if (!stat?.isDirectory()) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => ({ path: path.join(directory, entry.name), scope }));
};

const sourcePaths = async (
  agent: AgentKind,
  homes: AgentHomes,
  project: string | undefined,
): Promise<{ path: string; scope: ConfigScope }[]> => {
  const p = (relative: string) =>
    project ? [{ path: path.join(project, relative), scope: 'project' as const }] : [];
  switch (agent) {
    case 'codex':
      return [
        { path: path.join(homes.codexHome, 'config.toml'), scope: 'user' },
        { path: path.join(homes.codexHome, 'rules', 'skillops.rules'), scope: 'user' },
        ...p('.codex/config.toml'),
        ...p('.codex/rules/skillops.rules'),
        ...p('AGENTS.md'),
        ...(await filesIn(path.join(homes.codexHome, 'rules'), 'user')),
        ...(project ? await filesIn(path.join(project, '.codex', 'rules'), 'project') : []),
      ];
    case 'claude':
      return [
        { path: path.join(homes.claudeHome, 'settings.json'), scope: 'user' },
        ...p('.claude/settings.json'),
        ...p('.claude/settings.local.json'),
        ...p('CLAUDE.md'),
        ...p('AGENTS.md'),
        ...(await filesIn(path.join(homes.claudeHome, 'rules'), 'user')),
        ...(project ? await filesIn(path.join(project, '.claude', 'rules'), 'project') : []),
      ];
    case 'gemini':
      return [
        { path: path.join(homes.geminiHome, 'settings.json'), scope: 'user' },
        { path: path.join(homes.geminiHome, 'policies', 'skillops.toml'), scope: 'user' },
        ...p('.gemini/settings.json'),
        ...p('GEMINI.md'),
        ...(await filesIn(path.join(homes.geminiHome, 'policies'), 'user')),
      ];
  }
};

const inspectSource = async (target: string, scope: ConfigScope): Promise<ConfigSource> => {
  const stat = await fs.lstat(target).catch(() => undefined);
  const readable =
    stat !== undefined &&
    stat.isFile() &&
    (await fs.access(target, constants.R_OK).then(
      () => true,
      () => false,
    ));
  return {
    path: target,
    scope,
    exists: stat !== undefined,
    readable,
    summary: !stat ? 'Not created' : !readable ? 'Unreadable' : `${stat.size} bytes`,
  };
};

const containsKey = (texts: readonly string[], pattern: string): boolean => {
  const regex = new RegExp(`(?:"(?:${pattern})"\\s*:|\\b(?:${pattern})\\b)`, 'i');
  return texts.some((text) => regex.test(text));
};

export interface DiscoveryOptions {
  readonly locate?: (command: string) => Promise<string | undefined>;
  readonly probe?: (executable: string) => Promise<{ version?: string; warning?: string }>;
}

/** Inspects each agent's installation and native configuration without changing anything. */
export const discoverAgentConfiguration = async (
  homes: AgentHomes,
  projectRoot: string | undefined,
  options: DiscoveryOptions = {},
): Promise<readonly AgentOverview[]> => {
  const locate = options.locate ?? locateExecutable;
  const probe = options.probe ?? probeVersion;
  return Promise.all(
    (Object.keys(AGENTS) as AgentKind[]).map(async (agent): Promise<AgentOverview> => {
      const executable = await locate(AGENTS[agent].command);
      const { version, warning } = executable ? await probe(executable) : {};
      const paths = (await sourcePaths(agent, homes, projectRoot)).filter(
        (entry, index, all) =>
          all.findIndex((other) => path.resolve(other.path) === path.resolve(entry.path)) === index,
      );
      const sources = await Promise.all(
        paths.map((entry) => inspectSource(entry.path, entry.scope)),
      );
      const readableSources = sources.filter((source) => source.exists && source.readable);
      const texts = (
        await Promise.all(
          readableSources.map(async (source) => {
            const stat = await fs.stat(source.path);
            return stat.size <= MAX_READ_BYTES
              ? fs.readFile(source.path, 'utf8').catch(() => undefined)
              : undefined;
          }),
        )
      ).filter((text): text is string => text !== undefined);
      const categories = [
        containsKey(texts, 'mcpServers|mcp_servers') ? 'MCP configured' : undefined,
        containsKey(texts, 'hooks|BeforeTool|PreToolUse') ? 'hooks configured' : undefined,
        containsKey(texts, 'permissions|prefix_rule|commandPrefix')
          ? 'permissions/policies configured'
          : undefined,
        sources.some(
          (source) => source.exists && /AGENTS|CLAUDE|GEMINI/.test(path.basename(source.path)),
        )
          ? 'instructions'
          : undefined,
      ].filter((category): category is string => category !== undefined);
      const hasRestrictions = texts.some((text) => /(forbidden|"deny"|ask_user)/i.test(text));
      return {
        agent,
        availability: !executable ? 'notInstalled' : version ? 'available' : 'unavailable',
        version,
        executable,
        sources,
        categorySummary: categories.join(' · ') || 'No supported configuration detected',
        protectionSummary: hasRestrictions
          ? 'Native restriction rules detected; scope and overrides need review'
          : 'No recognized restriction rules detected',
        warnings: [
          ...(warning ? [warning] : []),
          ...(texts.length < readableSources.length
            ? ['Some configuration sources are too large or could not be read.']
            : []),
        ],
      };
    }),
  );
};
