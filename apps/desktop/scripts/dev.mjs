import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');

function run(cmd, args, opts = {}) {
  return spawn(cmd, args, {
    cwd: desktopDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...opts,
  });
}

function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timeout waiting for ${url}`));
        } else {
          setTimeout(check, 250);
        }
      });
    };
    check();
  });
}

// Build electron bundles first
const buildProc = run('node', ['scripts/build-electron.mjs']);
await new Promise((resolve, reject) => {
  buildProc.on('exit', (code) =>
    code === 0 ? resolve() : reject(new Error(`build-electron exited ${code}`)),
  );
});

// Start Vite dev server
const viteProc = run('npx', ['vite']);
await waitForServer('http://localhost:5173');

// Launch Electron pointing to dev server (strip ELECTRON_RUN_AS_NODE if inherited from host IDE)
const cleanEnv = { ...process.env, VITE_DEV_SERVER_URL: 'http://localhost:5173' };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const electronProc = run('npx', ['electron', '.'], {
  env: cleanEnv,
});

electronProc.on('exit', () => {
  viteProc.kill();
  process.exit(0);
});
