// Rebuild public/vendor/three.js from scripts/three-entry.js (the parts of three.js the game uses).
// Needs three@0.187.0 and esbuild resolvable from here, e.g. `npm i --no-save three@0.187.0 esbuild`.
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

await build({
  entryPoints: [fileURLToPath(new URL('./three-entry.js', import.meta.url))],
  outfile: fileURLToPath(new URL('../public/vendor/three.js', import.meta.url)),
  bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none',
  banner: { js: '/* three.js r187, MIT License, Copyright 2010-2025 three.js authors. See THREE-LICENSE.txt. Subset bundled for Mê Lộ. */' },
});
