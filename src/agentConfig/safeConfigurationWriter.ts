import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { MISSING, fingerprintOf, readBytes, readFingerprint } from './fingerprint';

interface ChangeManifest {
  readonly target: string;
  readonly backup?: string;
  readonly before: string;
  readonly after: string;
  readonly created: number;
  readonly operation: string;
}

export interface RevertibleOperation {
  readonly id: string;
  readonly targets: readonly string[];
  readonly appliedAt: number;
}

const MANIFEST_PREFIX = 'change-';
const MANIFEST_SUFFIX = '.json';
const PRIVATE_DIRECTORY = 0o700;
const PRIVATE_FILE = 0o600;

const replaceAtomically = async (target: string, content: Uint8Array | string): Promise<void> => {
  const temporary = path.join(path.dirname(target), `.skillops-${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporary, content);
    await fs.rename(temporary, target);
  } finally {
    await fs.rm(temporary, { force: true });
  }
};

/**
 * Writes agent configuration files atomically. Every write keeps a private backup and a
 * manifest, so the last SkillOps change can be reverted while the file is unchanged since.
 */
export class SafeConfigurationWriter {
  constructor(private readonly backupRoot: string) {}

  async write(target: string, content: string, operationId: string = randomUUID()): Promise<void> {
    const stat = await fs.lstat(target).catch(() => undefined);
    if (stat?.isSymbolicLink()) {
      throw new Error('SkillOps will not replace a symbolic-link configuration file.');
    }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await this.prepareBackupDirectory();
    const original = await readBytes(target);
    let backup: string | undefined;
    if (original !== undefined) {
      const safeName = path.basename(target).replace(/[^A-Za-z0-9._-]/g, '_');
      backup = path.join(this.backupRoot, `original-${randomUUID()}-${safeName}.bak`);
      await fs.writeFile(backup, original, { mode: PRIVATE_FILE });
    }
    let replaced = false;
    try {
      await replaceAtomically(target, content);
      replaced = true;
      const manifest: ChangeManifest = {
        target: path.resolve(target),
        backup,
        before: fingerprintOf(original),
        after: fingerprintOf(await fs.readFile(target)),
        created: Date.now(),
        operation: operationId,
      };
      const manifestPath = path.join(
        this.backupRoot,
        `${MANIFEST_PREFIX}${randomUUID()}${MANIFEST_SUFFIX}`,
      );
      await fs.writeFile(`${manifestPath}.tmp`, JSON.stringify(manifest, null, 2), {
        mode: PRIVATE_FILE,
      });
      await fs.rename(`${manifestPath}.tmp`, manifestPath);
    } catch (error) {
      if (replaced) await this.restore(target, original).catch(() => undefined);
      throw error;
    }
  }

  async restore(target: string, original: Uint8Array | undefined): Promise<void> {
    if (original === undefined) {
      await fs.rm(target, { force: true });
      return;
    }
    await replaceAtomically(target, original);
  }

  /** Operations whose every file still has the content SkillOps wrote, newest first. */
  async revertibleOperations(): Promise<readonly RevertibleOperation[]> {
    const manifests = await this.manifests();
    const byOperation = new Map<string, ChangeManifest[]>();
    manifests.forEach(({ manifest }) =>
      byOperation.set(manifest.operation, [
        ...(byOperation.get(manifest.operation) ?? []),
        manifest,
      ]),
    );
    const operations = await Promise.all(
      [...byOperation.entries()].map(
        async ([id, records]): Promise<RevertibleOperation | undefined> => {
          const intact = await Promise.all(
            records.map(
              async (record) =>
                (await readFingerprint(record.target).catch(() => undefined)) === record.after,
            ),
          );
          return intact.every(Boolean)
            ? {
                id,
                targets: records.map((record) => record.target),
                appliedAt: Math.max(...records.map((record) => record.created)),
              }
            : undefined;
        },
      ),
    );
    return operations
      .filter((operation): operation is RevertibleOperation => operation !== undefined)
      .sort((left, right) => right.appliedAt - left.appliedAt);
  }

  async revert(operation: RevertibleOperation): Promise<void> {
    const records = (await this.manifests()).filter(
      ({ manifest }) => manifest.operation === operation.id,
    );
    if (!records.length) throw new Error('The SkillOps change is no longer available to revert.');
    const originals = await Promise.all(
      records.map(async ({ manifest }) => {
        if ((await readFingerprint(manifest.target)) !== manifest.after) {
          throw new Error(
            `${path.basename(manifest.target)} changed since SkillOps updated it. Open the source and resolve it manually.`,
          );
        }
        return {
          target: manifest.target,
          bytes: manifest.backup ? await fs.readFile(manifest.backup) : undefined,
          snapshot: await readBytes(manifest.target),
        };
      }),
    );
    const restored: typeof originals = [];
    try {
      for (const original of [...originals].reverse()) {
        await this.restore(original.target, original.bytes);
        restored.push(original);
      }
    } catch (error) {
      for (const original of [...restored].reverse()) {
        await this.restore(original.target, original.snapshot).catch(() => undefined);
      }
      throw error;
    }
    await Promise.all(records.map(({ file }) => fs.rm(file, { force: true })));
  }

  private async prepareBackupDirectory(): Promise<void> {
    await fs.mkdir(this.backupRoot, { recursive: true, mode: PRIVATE_DIRECTORY });
    const stat = await fs.lstat(this.backupRoot);
    if (!stat.isDirectory()) throw new Error('The SkillOps backup path must be a directory.');
    if (process.platform !== 'win32') await fs.chmod(this.backupRoot, PRIVATE_DIRECTORY);
  }

  private async manifests(): Promise<{ file: string; manifest: ChangeManifest }[]> {
    const entries = await fs.readdir(this.backupRoot).catch(() => [] as string[]);
    const manifests = await Promise.all(
      entries
        .filter((name) => name.startsWith(MANIFEST_PREFIX) && name.endsWith(MANIFEST_SUFFIX))
        .map(async (name) => {
          const file = path.join(this.backupRoot, name);
          try {
            const manifest = JSON.parse(await fs.readFile(file, 'utf8')) as ChangeManifest;
            return typeof manifest.target === 'string' && typeof manifest.operation === 'string'
              ? { file, manifest }
              : undefined;
          } catch {
            return undefined;
          }
        }),
    );
    return manifests.filter(
      (entry): entry is { file: string; manifest: ChangeManifest } => entry !== undefined,
    );
  }
}

export { MISSING };
