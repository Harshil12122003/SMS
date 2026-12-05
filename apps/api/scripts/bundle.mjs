import { build } from 'esbuild';

await build({
  entryPoints: ['src/server.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile: 'dist/server.js',
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  external: [
    'express',
    'cors',
    'helmet',
    'compression',
    'dotenv',
    'zod',
    '@supabase/supabase-js',
  ],
});

console.log('Bundled apps/api/dist/server.js');
