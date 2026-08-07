import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Commands } from '../../src/constants.commands';
import { INSIGHTS_CONFIG } from '../../src/insights/constants';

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

  it('nests Explorer actions by platform while retaining palette commands', () => {
    expect(manifest.contributes.submenus).toEqual([
      { id: 'skillops.explorer', label: 'SkillOps' },
      { id: 'skillops.explorer.codex', label: 'Codex' },
      { id: 'skillops.explorer.claude', label: 'Claude' },
      { id: 'skillops.explorer.gemini', label: 'Gemini' },
    ]);
    expect(manifest.contributes.menus['explorer/context']).toEqual([
      {
        submenu: 'skillops.explorer',
        when: 'explorerResourceIsFolder',
        group: 'skillops',
      },
    ]);
    expect(manifest.contributes.menus['skillops.explorer']).toEqual([
      { submenu: 'skillops.explorer.codex', group: 'platform@1' },
      { submenu: 'skillops.explorer.claude', group: 'platform@2' },
      { submenu: 'skillops.explorer.gemini', group: 'platform@3' },
      { command: Commands.CopySkills, group: 'skills@1' },
    ]);
    expect(manifest.contributes.menus['skillops.explorer.codex']).toEqual([
      { command: Commands.CreateCodexSkill, group: 'actions@1' },
      { command: Commands.ShowCodexRunInsights, group: 'actions@2' },
      { command: Commands.ResumeCodexSession, group: 'actions@3' },
    ]);
    expect(manifest.contributes.menus['skillops.explorer.claude']).toEqual([
      { command: Commands.CreateClaudeSkill, group: 'actions@1' },
      { command: Commands.ShowClaudeRunInsights, group: 'actions@2' },
      { command: Commands.ResumeClaudeSession, group: 'actions@3' },
    ]);
    expect(manifest.contributes.menus['skillops.explorer.gemini']).toEqual([
      { command: Commands.CreateGeminiSkill, group: 'actions@1' },
      { command: Commands.ShowGeminiRunInsights, group: 'actions@2' },
    ]);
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
    const source = readFileSync('src/sidebar/skillOpsTree.ts', 'utf8');
    expect(source).not.toContain('/insights/');
    expect(source).not.toContain('buildInsightsReport');
    expect(source).not.toContain('workspace.');
    expect(source).toContain("'Show Run Insights'");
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
