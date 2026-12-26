const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

const outDir = path.join(__dirname, '..', 'src', 'renderer', 'dist');
fs.mkdirSync(outDir, { recursive: true });

async function build() {
  await esbuild.build({
    entryPoints: [path.join(__dirname, '..', 'src', 'renderer', 'js', 'app.js')],
    bundle: true,
    platform: 'browser',
    target: ['chrome130'],
    format: 'iife',
    sourcemap: false,
    minify: true,
    outfile: path.join(outDir, 'app.bundle.js'),
    define: {
      'process.env.NODE_ENV': '"production"'
    }
  });
  console.log('[build:renderer] Built src/renderer/dist/app.bundle.js');
}

build().catch((err) => {
  console.error('[build:renderer] Failed:', err);
  process.exit(1);
});
