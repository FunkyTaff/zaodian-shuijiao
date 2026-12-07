import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const electronBin = require('electron');

const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const args = process.argv.slice(2);
const proc = spawn(electronBin, ['.', ...args], {
  cwd: desktopDir,
  stdio: 'inherit',
  env: cleanEnv,
});

proc.on('exit', (code) => {
  process.exit(code ?? 0);
});
