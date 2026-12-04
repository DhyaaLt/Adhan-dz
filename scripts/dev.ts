import { spawn } from 'node:child_process';
import path from 'node:path';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

async function waitForPort(url: string, timeoutMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

async function main() {
  // Initial Electron TypeScript compile
  await new Promise<void>((resolve, reject) => {
    const tsc = spawn(npmCmd, ['run', 'build:electron'], {
      stdio: 'inherit',
      shell: isWin,
    });
    tsc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tsc exited ${code}`))));
  });

  // Start Vite dev server
  const vite = spawn(npxCmd, ['vite', '--port', '5173'], {
    stdio: 'inherit',
    shell: isWin,
  });

  await waitForPort('http://localhost:5173');

  // Watch electron TS files
  const tscWatch = spawn(npxCmd, ['tsc', '-p', 'tsconfig.electron.json', '--watch', '--preserveWatchOutput'], {
    stdio: 'inherit',
    shell: isWin,
  });

  const electronEnv: NodeJS.ProcessEnv = { ...process.env, VITE_DEV_SERVER_URL: 'http://localhost:5173' };
  delete electronEnv.ELECTRON_RUN_AS_NODE;

  // Launch Electron pointing at Vite dev server
  const electron = spawn(npxCmd, ['electron', path.resolve('dist-electron/electron/main.js')], {
    stdio: 'inherit',
    shell: isWin,
    env: electronEnv,
  });

  const cleanup = () => {
    vite.kill();
    tscWatch.kill();
    electron.kill();
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  electron.on('exit', (code) => {
    cleanup();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
