import path from 'node:path';
import {
  AGENTS,
  SCOPE_LABELS,
  type AgentAvailability,
  type AgentKind,
  type AgentOverview,
} from '../../agentConfig/models';
import type { AgentSettingsViewModel } from './protocol';

const STATUS: Readonly<Record<AgentAvailability, string>> = {
  available: 'Available',
  notInstalled: 'Not installed',
  unavailable: 'Unavailable',
};

const displayPath = (value: string, userHome: string) =>
  value === userHome || value.startsWith(userHome + path.sep)
    ? `~${value.slice(userHome.length)}`
    : value;

export const isAgentKind = (value: unknown): value is AgentKind =>
  typeof value === 'string' && Object.hasOwn(AGENTS, value);

export const firstReadableSource = (overview: AgentOverview | undefined) =>
  overview?.sources.find((source) => source.exists && source.readable);

export const toAgentSettingsViewModel = (
  overviews: readonly AgentOverview[],
  selected: AgentKind | undefined,
  userHome: string,
): AgentSettingsViewModel => {
  const current = overviews.find((overview) => overview.agent === selected) ?? overviews[0];
  return {
    rows: overviews.map((overview) => ({
      agent: overview.agent,
      name: AGENTS[overview.agent].displayName,
      status: STATUS[overview.availability],
      version: overview.version ?? '—',
      configuration: overview.categorySummary,
      protection: overview.protectionSummary,
    })),
    selected: current?.agent,
    details: current && {
      heading: `${AGENTS[current.agent].displayName} — ${STATUS[current.availability]}${
        current.version ? ` (${current.version})` : ''
      }`,
      configuration: current.categorySummary,
      restrictions: current.protectionSummary,
      sources: current.sources.map((source) => ({
        scope: SCOPE_LABELS[source.scope],
        path: displayPath(source.path, userHome),
        summary: source.summary,
      })),
      warnings: current.warnings,
      canOpenSource: firstReadableSource(current) !== undefined,
    },
  };
};
