import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Load the existing demo workflow from its original source while the screens are migrated.
const previewId = '\0virtual:pln-preview';
const file = (name) => fileURLToPath(new URL('./dist/' + name, import.meta.url));

export default defineConfig({
  base: './',
  build: { outDir: 'frontend-dist' },
  plugins: [{
    name: 'pln-preview-workflow',
    resolveId(id) {
      return id === 'virtual:pln-preview' ? previewId : null;
    },
    async load(id) {
      if (id !== previewId) return null;
      const index = file('index.html');
      this.addWatchFile(index);
      const html = await readFile(index, 'utf8');
      const scripts = [...html.matchAll(/<script src="([^"]+\.js)" defer><\/script>/g)];
      if (scripts.length === 0) throw new Error('Skrip demo IMS tidak terdaftar di dist/index.html.');
      const modules = await Promise.all(scripts.map(([, src]) => {
        const path = file(src);
        this.addWatchFile(path);
        return readFile(path, 'utf8');
      }));
      return modules.join('\n\n');
    },
    async generateBundle() {
      const fileName = 'plus-jakarta-sans-OFL.txt';
      this.emitFile({ type: 'asset', fileName, source: await readFile(file(fileName)) });
    }
  }]
});
