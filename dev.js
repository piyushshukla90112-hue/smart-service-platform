import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const serverPath = path.join(__dirname, 'server');
const clientPath = path.join(__dirname, 'client');

console.log('🚀 Starting Smart Service Management Platform...\n');

// Spawn Server
const serverProcess = spawn(process.execPath, ['--watch-path=src', 'src/server.js'], {
  cwd: serverPath,
  stdio: 'inherit',
});

// Spawn Client
const clientProcess = spawn(process.execPath, ['./node_modules/vite/bin/vite.js'], {
  cwd: clientPath,
  stdio: 'inherit',
});

serverProcess.on('error', (err) => {
  console.error('Failed to start server:', err);
});

clientProcess.on('error', (err) => {
  console.error('Failed to start client:', err);
});

const cleanExit = () => {
  serverProcess.kill();
  clientProcess.kill();
  process.exit();
};

process.on('SIGINT', cleanExit);
process.on('SIGTERM', cleanExit);
