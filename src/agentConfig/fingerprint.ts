import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';

export const MISSING = '<missing>';

export const fingerprintOf = (bytes: Uint8Array | undefined): string =>
  bytes === undefined ? MISSING : createHash('sha256').update(bytes).digest('hex');

/** SHA-256 of a configuration file, or `<missing>`. Symbolic links are never managed. */
export const readFingerprint = async (target: string): Promise<string> => {
  const stat = await fs.lstat(target).catch(() => undefined);
  if (stat === undefined) return MISSING;
  if (stat.isSymbolicLink()) {
    throw new Error('SkillOps will not manage a symbolic-link configuration file.');
  }
  return fingerprintOf(await fs.readFile(target));
};

export const readBytes = async (target: string): Promise<Buffer | undefined> => {
  const stat = await fs.lstat(target).catch(() => undefined);
  return stat === undefined ? undefined : fs.readFile(target);
};
