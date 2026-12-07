// Accès à distance : lance IMOMEET (site + API sur le port 4000) et ouvre un tunnel Cloudflare.
// Usage : npm run remote   (nécessite cloudflared : https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const win = process.platform === 'win32';
const PORT = process.env.PORT || 4000;

if (!fs.existsSync('apps/web/dist/index.html')) {
  console.error('Le site n\'est pas compilé. Lancez d\'abord : npm run build:web');
  process.exit(1);
}

const api = spawn(win ? 'npm.cmd' : 'npm', ['start', '--workspace', 'apps/api'], { stdio: 'inherit', shell: win, env: { ...process.env, NODE_ENV: 'production' } });

const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], { shell: win });
let shown = false;
const watch = (chunk) => {
  const m = chunk.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if (m && !shown) {
    shown = true;
    const line = '='.repeat(70);
    console.log(`\n${line}\n  IMOMEET est accessible à distance : ${m[0]}\n  Administration : ${m[0]}/admin\n  (adresse valable tant que cette fenêtre reste ouverte)\n${line}\n`);
    fs.writeFileSync('ADRESSE-DISTANTE.txt', `${m[0]}\n${new Date().toISOString()}\n`);
  }
};
tunnel.stdout.on('data', watch);
tunnel.stderr.on('data', watch);
tunnel.on('exit', (code) => console.log(`Tunnel arrêté (code ${code}).`));

const stop = () => { api.kill(); tunnel.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
