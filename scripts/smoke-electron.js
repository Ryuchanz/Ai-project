/**
 * Launches the real Electron application in automated smoke-test mode,
 * verifies all 6 views render without runtime/console errors, verifies
 * real Canvas2D QR generation + jsQR self-decode inside Chromium, and exits cleanly.
 */
const { spawn } = require('child_process');
const path = require('path');

const electronBin = require('electron');
const projectRoot = path.join(__dirname, '..');

const child = spawn(electronBin, [projectRoot, '--smoke-test'], {
  env: { ...process.env, QR_STUDIO_SMOKE: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (d) => { stdout += d.toString(); });
child.stderr.on('data', (d) => { stderr += d.toString(); });

const timeout = setTimeout(() => {
  child.kill('SIGTERM');
  console.error('[smoke] Timed out after 25s');
  process.exit(1);
}, 25000);

child.on('exit', (code) => {
  clearTimeout(timeout);
  if (stdout.trim()) console.log(stdout.trim());
  if (stderr.trim()) console.error(stderr.trim());
  if (code !== 0) {
    console.error(`[smoke] Electron exited with code ${code}`);
    process.exit(code || 1);
  }
  console.log('[PASS] Electron real-app smoke test succeeded');
});
