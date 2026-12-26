import path from 'node:path';
import type { RawEvent } from '../models/codexEvent';
import { asObject } from '../parser/jsonlParser';

const stringValues = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

const environmentPaths = (payload: Record<string, unknown>): readonly string[] => {
  const environments = asObject(asObject(asObject(payload.state)?.environments)?.environments);
  return environments
    ? Object.values(environments)
        .map((environment) => asObject(environment)?.cwd)
        .filter((cwd): cwd is string => typeof cwd === 'string')
    : [];
};

const eventProjectPaths = (event: RawEvent): readonly string[] => {
  const payload = asObject(event.payload?.payload);
  if (!payload) return [];
  return [
    ...(typeof payload.cwd === 'string' ? [payload.cwd] : []),
    ...stringValues(payload.workspace_roots),
    ...environmentPaths(payload),
  ];
};

/**
 * A forked rollout starts with its own `session_meta`, then repeats its parent's
 * `session_meta` and history. Only the fork's own paths may decide its project.
 */
const ownProjectEvents = (events: readonly RawEvent[]): readonly RawEvent[] => {
  const firstMetaIndex = events.findIndex((event) => event.type === 'session_meta');
  if (firstMetaIndex < 0) return events;
  const ownMeta = asObject(events[firstMetaIndex]?.payload?.payload);
  const isFork = typeof ownMeta?.forked_from_id === 'string';
  const hasOwnCwd = typeof ownMeta?.cwd === 'string';
  if (isFork && hasOwnCwd) return events.slice(0, firstMetaIndex + 1);
  return events.filter((event, index) => event.type !== 'session_meta' || index === firstMetaIndex);
};

export const projectPaths = (events: readonly RawEvent[]): string[] =>
  ownProjectEvents(events).flatMap(eventProjectPaths);

export const belongsToProject = (
  events: readonly RawEvent[],
  projectRoot: string,
): boolean | undefined => {
  const recordedPaths = projectPaths(events);
  if (!recordedPaths.length) return undefined;

  const root = path.resolve(projectRoot);
  return recordedPaths.some((recorded) => {
    const relative = path.relative(root, path.resolve(recorded));
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
  });
};
