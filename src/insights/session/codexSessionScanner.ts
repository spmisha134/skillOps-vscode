import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CODEX_PATHS } from '../constants';
import type { SessionFile } from '../models/session';
import type { InsightsSettings } from '../models/settings';

export interface SessionScanResult {
  readonly files: readonly SessionFile[];
  readonly warnings: readonly string[];
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'unknown error';

export const resolveCodexHome = (value: string, userHome = os.homedir()): string => {
  const trimmed = value.trim();
  if (trimmed === '~') return path.resolve(userHome);
  if (trimmed.startsWith('~/')) return path.resolve(userHome, trimmed.slice(2));
  return path.resolve(trimmed);
};

const inspectSessionFile = async (filePath: string, fileName: string): Promise<SessionFile> => {
  const stat = await fs.stat(filePath);
  return {
    path: path.resolve(filePath),
    fileName,
    lastModifiedMs: stat.mtimeMs,
    sizeBytes: stat.size,
  };
};

const collectSessionFiles = async (directory: string): Promise<SessionScanResult> => {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    return {
      files: [],
      warnings: [`Could not read directory ${directory}: ${errorMessage(error)}`],
    };
  }

  const results = await Promise.all(
    entries.map(async (entry): Promise<SessionScanResult> => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return collectSessionFiles(entryPath);
      if (!entry.isFile() || !entry.name.endsWith(CODEX_PATHS.jsonlExtension)) {
        return { files: [], warnings: [] };
      }
      try {
        return {
          files: [await inspectSessionFile(entryPath, entry.name)],
          warnings: [],
        };
      } catch (error) {
        return {
          files: [],
          warnings: [`Could not inspect session file ${entryPath}: ${errorMessage(error)}`],
        };
      }
    }),
  );

  return {
    files: results.flatMap(({ files }) => files),
    warnings: results.flatMap(({ warnings }) => warnings),
  };
};

const sessionOrder = (left: SessionFile, right: SessionFile): number =>
  Number(right.fileName.startsWith(CODEX_PATHS.rolloutPrefix)) -
    Number(left.fileName.startsWith(CODEX_PATHS.rolloutPrefix)) ||
  right.lastModifiedMs - left.lastModifiedMs ||
  left.fileName.localeCompare(right.fileName);

export const scanSessions = async (settings: InsightsSettings): Promise<SessionScanResult> => {
  const codexHome = resolveCodexHome(settings.codexHomePath);
  try {
    if (!(await fs.stat(codexHome)).isDirectory()) {
      return { files: [], warnings: [`Codex home is not a directory: ${codexHome}`] };
    }
  } catch {
    return { files: [], warnings: [`Codex home does not exist: ${codexHome}`] };
  }

  const sessionsDirectory = path.join(codexHome, CODEX_PATHS.sessionsDirectory);
  try {
    if (!(await fs.stat(sessionsDirectory)).isDirectory()) {
      return {
        files: [],
        warnings: [`Codex sessions path is not a directory: ${sessionsDirectory}`],
      };
    }
  } catch {
    return {
      files: [],
      warnings: [`Codex sessions folder does not exist: ${sessionsDirectory}`],
    };
  }

  const result = await collectSessionFiles(sessionsDirectory);
  return {
    files: [...result.files].sort(sessionOrder).slice(0, settings.maxSessionsToScan),
    warnings: result.warnings,
  };
};
