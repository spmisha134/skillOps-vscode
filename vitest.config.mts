import { readFile } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vitest/config';

function textTemplates(): Plugin {
  return {
    name: 'skillops-text-templates',
    enforce: 'pre',
    async load(id) {
      if (id.endsWith('.md') || id.endsWith('.yaml')) {
        return `export default ${JSON.stringify(await readFile(id, 'utf8'))};`;
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [textTemplates()],
  test: { environment: 'node' },
});
