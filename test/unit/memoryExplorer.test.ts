import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  claudeRepositoryKey,
  discoverClaudeMemories,
  encodeClaudeProjectPath,
} from '../../src/memory/claudeMemoryDiscoverer';
import { discoverCodexMemories } from '../../src/memory/codexMemoryDiscoverer';
import { discoverMemories } from '../../src/memory/memoryExplorerService';
import { memoryExcerpts } from '../../src/memory/memoryPreview';
import { readMemorySource } from '../../src/memory/memorySourceReader';
import {
  defaultFilters,
  sanitizeFilters,
  toMemoryExplorerViewModel,
} from '../../src/webviews/memoryExplorer/viewModelMapper';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-memory-')));
  roots.push(root);
  return root;
};
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

const write = async (file: string, content: string | Uint8Array) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content);
};

describe('memory source reader', () => {
  it('refuses symlinks, escapes, binary files, and invalid UTF-8', async () => {
    const root = await createRoot();
    const outside = await createRoot();
    await write(path.join(outside, 'secret.md'), 'secret');
    await fs.symlink(path.join(outside, 'secret.md'), path.join(root, 'link.md'));
    await write(path.join(root, 'binary.md'), new Uint8Array([65, 0, 66]));
    await write(path.join(root, 'latin1.md'), new Uint8Array([0xe9]));
    await write(path.join(root, 'ok.md'), 'fine');

    await expect(readMemorySource(path.join(root, 'link.md'), root)).rejects.toThrow(
      'Memory source escapes its recognized root.',
    );
    await expect(readMemorySource(path.join(root, 'binary.md'), root)).rejects.toThrow(
      'Binary memory sources are not supported.',
    );
    await expect(readMemorySource(path.join(root, 'latin1.md'), root)).rejects.toThrow(
      'not valid UTF-8',
    );
    await expect(readMemorySource(path.join(root, 'ok.md'), root, 2)).rejects.toThrow(
      'larger than 2 MiB',
    );
    await expect(readMemorySource(path.join(root, 'ok.md'), root)).resolves.toBe('fine');
  });
});

describe('Codex memories', () => {
  it('reads v1 and v2 stores, merges identical content, and infers the project', async () => {
    const codexHome = await createRoot();
    const project = await createRoot();
    await write(path.join(codexHome, 'memories', 'MEMORY.md'), `# Notes\nWork in ${project}\n`);
    await write(path.join(codexHome, 'memories_v2', 'MEMORY.md'), `# Notes\nWork in ${project}\n`);
    await write(path.join(codexHome, 'memories_v2', 'a', 'memory_summary.md'), 'Prefer pnpm.');
    await write(path.join(codexHome, 'memories_v2', 'ignored.md'), 'not recognized');

    const { memories, warnings } = await discoverCodexMemories(codexHome, project);

    expect(warnings).toEqual([]);
    expect(memories.map((memory) => [memory.name, memory.storageVersion])).toEqual([
      ['Memory', 'v1 + v2 (identical content)'],
      ['Memory summary', 'v2'],
    ]);
    expect(memories[0]).toMatchObject({
      scope: 'global',
      association: 'inferred',
      projectName: path.basename(project),
    });
    expect(memories[1]?.association).toBe('unknown');
  });

  it('warns when no store exists', async () => {
    expect((await discoverCodexMemories(await createRoot())).warnings).toEqual([
      'Codex memory storage has not been created under the effective Codex home.',
    ]);
  });
});

describe('Claude memories', () => {
  it('reads project memory folders and recognizes the current project', async () => {
    const claudeHome = await createRoot();
    const project = await createRoot();
    await fs.mkdir(path.join(project, '.git'));
    const key = encodeClaudeProjectPath(project);
    const memoryRoot = path.join(claudeHome, 'projects', key, 'memory');
    await write(path.join(memoryRoot, 'MEMORY.md'), '- [Style](style.md) — hook\n');
    await write(
      path.join(memoryRoot, 'style.md'),
      '---\nname: style\ntype: feedback\nmodified: 2026-12-01\n---\n# No co-author\nNever add trailers.\n',
    );
    await write(path.join(claudeHome, 'projects', 'other-project', 'memory', 'x.md'), 'Other.');

    const { memories, warnings } = await discoverClaudeMemories(claudeHome, project);

    expect(warnings).toEqual([]);
    expect(await claudeRepositoryKey(project)).toBe(key);
    const style = memories.find((memory) => memory.name === 'No co-author');
    expect(style).toMatchObject({
      kind: 'feedback',
      scope: 'project',
      association: 'inferred',
      projectName: path.basename(project),
      projectPath: project,
      providerModified: '2026-12-01',
    });
    expect(memories.find((memory) => memory.name === 'MEMORY')?.kind).toBe('Memory index');
    expect(memories.find((memory) => memory.name === 'x')).toMatchObject({
      projectName: 'other-project',
      association: 'unknown',
    });
  });

  it('uses the main repository key for a git worktree', async () => {
    const main = await createRoot();
    const worktree = await createRoot();
    const gitDir = path.join(main, '.git', 'worktrees', 'wt');
    await fs.mkdir(gitDir, { recursive: true });
    await fs.writeFile(path.join(gitDir, 'commondir'), '../..\n');
    await fs.writeFile(path.join(worktree, '.git'), `gitdir: ${gitDir}\n`);

    expect(await claudeRepositoryKey(worktree)).toBe(encodeClaudeProjectPath(main));
  });

  it('reads a configured autoMemoryDirectory with unknown scope', async () => {
    const claudeHome = await createRoot();
    const custom = await createRoot();
    await write(path.join(custom, 'notes.md'), 'Custom guidance.');
    await write(
      path.join(claudeHome, 'settings.json'),
      JSON.stringify({ autoMemoryDirectory: custom }),
    );
    await fs.mkdir(path.join(claudeHome, 'projects'));

    const { memories } = await discoverClaudeMemories(claudeHome);

    expect(memories).toHaveLength(1);
    expect(memories[0]).toMatchObject({
      scope: 'unknown',
      storageVersion: 'Configured custom memory directory',
    });
  });
});

describe('memory preview and filters', () => {
  it('shows guidance without code, links, or storage metadata, preferring matches', () => {
    const content = [
      '---',
      'name: x',
      '---',
      '# Build',
      '- Use [pnpm](https://pnpm.io) for `install`.',
      'rollout_path: /tmp/x.jsonl',
      '```bash',
      'rm -rf /',
      '```',
      '# Style',
      '- **Never** add trailers.',
    ].join('\n');

    expect(memoryExcerpts(content)).toEqual([
      { topic: 'Build', guidance: 'Use pnpm for install.' },
      { topic: 'Style', guidance: 'Never add trailers.' },
    ]);
    expect(memoryExcerpts(content, 'trailers')).toEqual([
      { topic: 'Style', guidance: 'Never add trailers.' },
    ]);
  });

  it('filters, selects, and keeps untrusted filter values safe', async () => {
    const codexHome = await createRoot();
    const claudeHome = await createRoot();
    await write(path.join(codexHome, 'memories', 'MEMORY.md'), 'Prefer pnpm.');
    await write(path.join(claudeHome, 'projects', 'p', 'memory', 'a.md'), '# Alpha\nUse tabs.');
    const result = await discoverMemories({ codexHome, claudeHome });

    const all = toMemoryExplorerViewModel({
      result,
      filters: sanitizeFilters({ provider: 'nope' as never, query: 'x'.repeat(500) }),
      userHome: os.homedir(),
    });
    expect(all.filters.provider).toBe('all');
    expect(all.filters.query).toHaveLength(200);

    const claude = toMemoryExplorerViewModel({
      result,
      filters: defaultFilters('claude'),
      userHome: os.homedir(),
    });
    expect(claude.rows.map((row) => row.name)).toEqual(['Alpha']);
    expect(claude.selectedId).toBe(claude.rows[0]?.id);
    expect(claude.preview.excerpts).toEqual([{ topic: 'Alpha', guidance: 'Use tabs.' }]);
    expect(claude.status).toBe('2 local memories found. Read-only.');

    const removed = toMemoryExplorerViewModel({
      result: { memories: [], warnings: [] },
      filters: defaultFilters('codex'),
      selectedId: 'gone',
      removedExternally: true,
      userHome: os.homedir(),
    });
    expect(removed.preview.title).toBe('Memory removed externally');
    expect(removed.status).toBe('No recognized local memories were found.');
  });
});
