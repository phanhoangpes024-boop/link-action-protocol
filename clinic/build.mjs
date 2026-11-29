import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
await build({
  absWorkingDir: root,
  entryPoints: ['worker.js'],
  outfile: 'dist/server/index.js',
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  bundle: true,
  loader: { '.webp': 'binary' },
  // app.js also exports the local sqlite factory; the Worker entry imports only createClinicApp.
  external: ['node:sqlite', 'node:fs'],
});
await mkdir(new URL('./dist/.openai/', import.meta.url), { recursive: true });
await copyFile(new URL('./.openai/hosting.json', import.meta.url), new URL('./dist/.openai/hosting.json', import.meta.url));
