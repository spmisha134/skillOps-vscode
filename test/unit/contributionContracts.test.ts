import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Commands } from '../../src/constants.commands';
import { INSIGHTS_CONFIG } from '../../src/insights/constants';
import { type MenuEntry, SKILLOPS_MENU } from '../../src/menu/skillOpsMenu';

interface ExtensionManifest {
  readonly displayName: string;
  readonly icon: string;
  readonly contributes: {
    readonly commands: readonly {
      readonly command: string;
      readonly title: string;
      readonly category: string;
      readonly icon: string | { readonly light: string; readonly dark: string };
    }[];
    readonly submenus: readonly { readonly id: string; readonly label: string }[];
    readonly menus: Readonly<
      Record<
        string,
        readonly {
          readonly command?: string;
          readonly submenu?: string;
          readonly when?: string;
          readonly group?: string;
        }[]
      >
    >;
    readonly configuration: {
      readonly title: string;
      readonly properties: Readonly<Record<string, { readonly default: unknown }>>;
    };
    readonly viewsContainers: {
      readonly activitybar: readonly {
        readonly id: string;
        readonly title: string;
        readonly icon: string;
      }[];
    };
    readonly views: Readonly<
      Record<
        string,
        readonly {
          readonly id: string;
          readonly name: string;
          readonly contextualTitle?: string;
        }[]
      >
    >;
  };
}

const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as ExtensionManifest;

describe('VS Code contribution contracts', () => {
  it('keeps registered command constants aligned with package contributions', () => {
    const contributed = manifest.contributes.commands.map(({ command }) => command).sort();
    expect(contributed).toEqual(Object.values(Commands).sort());
  });

  it('uses the PNG SkillOps artwork for Marketplace and command surfaces', () => {
    expect(manifest.icon).toBe('media/skillops.png');
    for (const command of manifest.contributes.commands) {
      expect(command.icon).toEqual({
        light: 'media/skillops.png',
        dark: 'media/skillops-dark.png',
      });
    }
  });

  it('keeps the Explorer SkillOps menu identical to the shared menu and sidebar', () => {
    expect(manifest.contributes.menus['explorer/context']).toEqual([
      {
        submenu: 'skillops.explorer',
        when: 'explorerResourceIsFolder',
        group: 'skillops',
      },
    ]);

    const titles = new Map(
      manifest.contributes.commands.map(({ command, title }) => [command, title] as const),
    );
    const labels = new Map(manifest.contributes.submenus.map(({ id, label }) => [id, label]));
    const explorerEntries = (menuId: string): unknown[] =>
      (manifest.contributes.menus[menuId] ?? []).map((item) =>
        item.submenu
          ? { label: labels.get(item.submenu), children: explorerEntries(item.submenu) }
          : { label: titles.get(item.command!), command: item.command },
      );
    const sharedEntries = (entries: readonly MenuEntry[]): unknown[] =>
      entries.map((entry) =>
        entry.kind === 'group'
          ? { label: entry.label, children: sharedEntries(entry.children) }
          : { label: entry.label, command: entry.command },
      );

    expect(explorerEntries('skillops.explorer')).toEqual(sharedEntries(SKILLOPS_MENU));
    // Every submenu is referenced by the shared menu, so none is orphaned.
    const groupIds = (entries: readonly MenuEntry[]): string[] =>
      entries.flatMap((entry) =>
        entry.kind === 'group' ? [entry.id, ...groupIds(entry.children)] : [],
      );
    expect(manifest.contributes.submenus.map(({ id }) => id).sort()).toEqual(
      ['skillops.explorer', ...groupIds(SKILLOPS_MENU)].sort(),
    );
  });

  it('orders each provider menu like the IntelliJ Tools → SkillOps menu', () => {
    const labels = (index: number) => {
      const entry = SKILLOPS_MENU[index];
      return entry?.kind === 'group' ? entry.children.map((child) => child.label) : [];
    };
    const full = ['Safety Rules…', 'Sessions', 'Skills', 'Show Memory', 'Show Run Insights'];
    expect(labels(0)).toEqual(full);
    expect(labels(1)).toEqual(full);
    expect(labels(2)).toEqual(['Safety Rules…', 'Skills', 'Show Run Insights']);
    expect(SKILLOPS_MENU.map((entry) => entry.label)).toEqual([
      'Codex',
      'Claude',
      'Gemini',
      'Copy Skills',
    ]);
  });

  it('keeps Agent Settings & Safety in the Command Palette only, like IntelliJ Find Action', () => {
    expect(manifest.contributes.commands).toContainEqual(
      expect.objectContaining({
        command: 'skillops.showAgentSettings',
        title: 'Agent Settings & Safety',
      }),
    );
    expect(JSON.stringify(manifest.contributes.menus)).not.toContain('skillops.showAgentSettings');
  });

  it('contributes the SkillOps Activity Bar container and sidebar', () => {
    expect(manifest.displayName).toBe('SkillOps');
    expect(manifest.contributes.viewsContainers.activitybar).toContainEqual({
      id: 'skillops',
      title: 'SkillOps',
      icon: 'media/skillops-activity.svg',
    });
    expect(manifest.contributes.views.skillops).toContainEqual(
      expect.objectContaining({
        id: 'skillops.sidebar',
        name: 'SkillOps',
        contextualTitle: 'SkillOps',
      }),
    );
    expect(manifest.contributes.configuration.title).toBe('SkillOps');
    expect(manifest.contributes.submenus[0]).toEqual({
      id: 'skillops.explorer',
      label: 'SkillOps',
    });
  });

  it('does not force SkillOps webview branding to uppercase', () => {
    const styles = [
      readFileSync('src/webviews/apps/runInsights/styles.css', 'utf8'),
      readFileSync('src/webviews/apps/skillCreation/styles.css', 'utf8'),
    ];
    const markup = [
      readFileSync('src/webviews/apps/runInsights/index.html', 'utf8'),
      readFileSync('src/webviews/apps/skillCreation/app.ts', 'utf8'),
    ];

    expect(markup.every((source) => source.includes('SkillOps ·'))).toBe(true);
    expect(styles.every((source) => !source.includes('text-transform: uppercase'))).toBe(true);
  });

  it('keeps the sidebar a static launcher without insights dependencies', () => {
    for (const file of ['src/sidebar/skillOpsTree.ts', 'src/menu/skillOpsMenu.ts']) {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toContain('/insights/');
      expect(source).not.toContain('buildInsightsReport');
      expect(source).not.toContain('workspace.');
    }
    expect(readFileSync('src/sidebar/skillOpsTree.ts', 'utf8')).toContain('SKILLOPS_MENU');
  });

  it('keeps configuration defaults aligned with the runtime reader', () => {
    const properties = manifest.contributes.configuration.properties;
    for (const [key, defaultValue] of Object.entries(INSIGHTS_CONFIG.defaults)) {
      const manifestKey = `skillops.insights.${key}`;
      expect(properties[manifestKey]?.default, manifestKey).toBe(defaultValue);
    }
    expect(properties['skillops.insights.autoRefreshEnabled']?.default).toBe(false);
  });
});
