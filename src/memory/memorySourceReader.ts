import { promises as fs } from 'node:fs';
import path from 'node:path';

export const MAX_MEMORY_BYTES = 2 * 1024 * 1024;

/**
 * Reads one memory file. Symbolic links, files outside their recognized root, files over
 * 2 MiB, binary files, and invalid UTF-8 are refused, as in the IntelliJ plugin.
 */
export const readMemorySource = async (
  source: string,
  root: string,
  maximumBytes = MAX_MEMORY_BYTES,
): Promise<string> => {
  if ((await fs.lstat(root)).isSymbolicLink()) {
    throw new Error('Symbolic-link memory roots are not followed.');
  }
  const [realRoot, realPath] = await Promise.all([fs.realpath(root), fs.realpath(source)]);
  const relative = path.relative(realRoot, realPath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Memory source escapes its recognized root.');
  }
  const stat = await fs.lstat(source);
  if (stat.isSymbolicLink()) throw new Error('Symbolic-link memory sources are not followed.');
  if (!stat.isFile()) throw new Error('Memory source is not a regular file.');
  if (stat.size > maximumBytes) throw new Error('Memory source is larger than 2 MiB.');
  const bytes = await fs.readFile(realPath);
  if (bytes.length > maximumBytes) throw new Error('Memory source is larger than 2 MiB.');
  if (bytes.includes(0)) throw new Error('Binary memory sources are not supported.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Memory source is not valid UTF-8.');
  }
};

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : 'unknown error';
