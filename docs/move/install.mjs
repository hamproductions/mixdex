import { spawnSync } from 'node:child_process';
const engine = process.argv[2];
if (process.platform === 'linux') spawnSync('npx', ['playwright', 'install-deps', engine], { stdio: 'ignore', timeout: 240000 });
for (let n = 1; n <= 6; n++) {
  const run = spawnSync('npx', ['playwright', 'install', engine], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 100000, encoding: 'utf8' });
  console.log(`try ${n}: ${run.status ?? run.signal}`, (run.stdout + run.stderr).split('\n').filter((l) => l && !/%/.test(l)).slice(-3).join(' | ').slice(0, 300));
  if (run.status === 0) process.exit(0);
}
process.exit(1);
