// Starts the app for the end-to-end tests on a fresh database.
// `next start` when a production build exists (CI builds first), otherwise `next dev`.
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';

const dir = process.env.MEDSTUDY_DATA_DIR;
if (!dir) throw new Error('MEDSTUDY_DATA_DIR is required');
rmSync(dir, { recursive: true, force: true });

const mode = process.env.E2E_SERVER ?? (existsSync('.next/BUILD_ID') ? 'start' : 'dev');
const child = spawn('npx', ['next', mode, '--port', process.env.E2E_PORT ?? '3100'], { stdio: 'inherit', env: process.env });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
