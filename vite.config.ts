import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Writes the names of all built files into dist/sw.js, so that one visit saves the whole app. The version changes only when a file changes. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  writeBundle({ dir }) {
    const files = (readdirSync(dir!, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.')).map((f) => `${f.parentPath}/${f.name}`.slice(dir!.length).replaceAll('\\', '/')).sort();
    const sw = readFileSync(`${dir}/sw.js`, 'utf8'), hash = createHash('sha256').update(sw); for (const f of files) hash.update(f).update(readFileSync(dir + f));
    if (!sw.includes('/*FILES*/') || !sw.includes('/*VERSION*/')) throw new Error('sw.js has no place for the files');
    writeFileSync(`${dir}/sw.js`, sw.replace('/*FILES*/', files.map((f) => JSON.stringify(f === '/index.html' ? '/' : f)).join(', ')).replace('/*VERSION*/', hash.digest('hex').slice(0, 12)));
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), offline()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/engine/**/*.test.ts'], environment: 'node', testTimeout: 180_000 },
});
