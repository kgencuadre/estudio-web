// Levanta la web de ejemplo (scripts/datos_de_prueba.py) en una carpeta temporal y entra al panel.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PANEL_PASSWORD = 'solo-para-pruebas';
const START_TIMEOUT_MS = 30000;

const freePort = () => new Promise((done) => {
  const probe = createServer().listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
});

async function waitForServer(url, child, log) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(`${url}/api/health`)).status < 500) return;
    } catch {
      await new Promise((done) => setTimeout(done, 200));
    }
  }
  throw new Error(`El servidor de ejemplo no arrancó:\n${log.join('').slice(-2000)}`);
}

export async function startSampleServer(root, args = []) {
  const venv = join(root, '.venv-mac/bin/python');
  const python = existsSync(venv) ? venv : join(root, '.venv/bin/python');
  const folder = await mkdtemp(join(tmpdir(), 'medir-'));
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(python, [join(root, 'scripts/datos_de_prueba.py'), '--carpeta', folder, '--puerto', String(port), ...args]);
  const log = [];
  child.stdout.on('data', (data) => log.push(String(data)));
  child.stderr.on('data', (data) => log.push(String(data)));
  const stop = async () => {
    child.kill();
    await rm(folder, { recursive: true, force: true });
  };
  try {
    await waitForServer(url, child, log);
    const response = await fetch(`${url}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PANEL_PASSWORD }),
    });
    if (!response.ok) throw new Error(`No se pudo entrar al panel de ejemplo (${response.status})`);
    return { url, token: (await response.json()).token, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
