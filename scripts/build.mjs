import { cp, mkdir, rm } from 'node:fs/promises';
import esbuild from 'esbuild';

const production = process.argv.includes('--production');

await rm('dist', { recursive: true, force: true });
await mkdir('dist/webview', { recursive: true });

await Promise.all([
  esbuild.build({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: 'dist/extension.js',
    external: ['vscode'],
    loader: { '.md': 'text', '.yaml': 'text' },
    minify: production,
    sourcemap: production ? false : 'external',
  }),
  esbuild.build({
    entryPoints: ['src/webviews/apps/skillCreation/main.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    outfile: 'dist/webview/skill-creation.js',
    minify: production,
    sourcemap: production ? false : 'external',
  }),
  esbuild.build({
    entryPoints: ['src/webviews/apps/runInsights/main.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    outfile: 'dist/webview/run-insights.js',
    minify: production,
    sourcemap: production ? false : 'external',
  }),
  esbuild.build({
    entryPoints: ['src/webviews/apps/copySkills/main.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    outfile: 'dist/webview/copy-skills.js',
    minify: production,
    sourcemap: production ? false : 'external',
  }),
  esbuild.build({
    entryPoints: ['src/webviews/apps/resumeSession/main.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    outfile: 'dist/webview/resume-session.js',
    minify: production,
    sourcemap: production ? false : 'external',
  }),
  cp('src/webviews/apps/copySkills/index.html', 'dist/webview/copy-skills.html'),
  cp('src/webviews/apps/copySkills/styles.css', 'dist/webview/copy-skills.css'),
  cp('src/webviews/apps/resumeSession/index.html', 'dist/webview/resume-session.html'),
  cp('src/webviews/apps/resumeSession/styles.css', 'dist/webview/resume-session.css'),
  cp('src/webviews/apps/runInsights/index.html', 'dist/webview/run-insights.html'),
  cp('src/webviews/apps/runInsights/styles.css', 'dist/webview/run-insights.css'),
  cp('src/webviews/apps/skillCreation/index.html', 'dist/webview/skill-creation.html'),
  cp('src/webviews/apps/skillCreation/styles.css', 'dist/webview/skill-creation.css'),
]);
