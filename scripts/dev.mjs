// Lance l'API et l'application web ensemble : npm run dev
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const procs = [
  ['api', ['run', 'dev', '--workspace', 'apps/api']],
  ['web', ['run', 'dev', '--workspace', 'apps/web']],
].map(([name, args]) => {
  const p = spawn(npm, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const prefix = (chunk) => chunk.toString().split(/\r?\n/).filter(Boolean).map((l) => `[${name}] ${l}`).join('\n');
  p.stdout.on('data', (c) => console.log(prefix(c)));
  p.stderr.on('data', (c) => console.error(prefix(c)));
  p.on('exit', (code) => console.log(`[${name}] arrêté (code ${code})`));
  return p;
});
const stop = () => { procs.forEach((p) => p.kill()); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
