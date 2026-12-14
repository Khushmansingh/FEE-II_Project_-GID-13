import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const backend = spawn(process.execPath, ['server/server.js'], {
    cwd: ROOT,
    stdio: 'inherit',
});

const frontend = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {
    cwd: ROOT,
    stdio: 'inherit',
});

function shutdown(code = 0) {
    backend.kill();
    frontend.kill();
    process.exit(code);
}

backend.on('exit', (code) => {
    if (code !== null && code !== 0) shutdown(code);
});

frontend.on('exit', (code) => {
    if (code !== null && code !== 0) shutdown(code);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
