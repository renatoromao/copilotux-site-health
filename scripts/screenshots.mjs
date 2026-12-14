// Captures README screenshots of the local preview at 2x, with a headless
// Chromium browser driven over the DevTools Protocol (no extra dependencies).
//
// Usage: npm run preview            (in another terminal)
//        npm run screenshots        -> docs/screenshots/*.png
// Env:   PREVIEW_URL (default http://localhost:4402), BROWSER (path to Chrome or Edge)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs/screenshots');
const base = process.env.PREVIEW_URL ?? 'http://localhost:4402';

const SHOTS = [
  { name: 'inline-portfolio', query: 'mode=inline&preset=mine', width: 760, height: 560 },
  { name: 'inline-site', query: 'mode=inline&preset=marketing', width: 760, height: 640 },
  { name: 'fullscreen-table', query: 'mode=fullscreen&preset=mine', width: 1180, height: 760 },
  { name: 'fullscreen-cards', query: 'mode=fullscreen&preset=mine', width: 1180, height: 760, click: '[role="radio"][aria-checked="false"] svg' },
  { name: 'fullscreen-dark', query: 'mode=fullscreen&preset=mine&theme=dark', width: 1180, height: 760 },
  { name: 'fullscreen-site', query: 'mode=fullscreen&preset=marketing', width: 1180, height: 900 },
  { name: 'inline-narrow-pt-br', query: 'mode=inline&preset=mine&lang=pt-br', width: 440, height: 720 }
];

const CANDIDATES = [
  process.env.BROWSER,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/microsoft-edge',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);

const browserPath = CANDIDATES.find((p) => existsSync(p));
if (!browserPath) {
  console.error('No Chrome or Edge found. Set BROWSER to its path.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'site-health-shots-'));
  const proc = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], {
    stdio: ['ignore', 'ignore', 'pipe']
  });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) resolve(m[1]);
    });
    proc.on('exit', () => reject(new Error('Browser exited before DevTools was ready')));
  });
  return { proc, profile, wsUrl };
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params, sessionId }));
    });
  return new Promise((resolve) => ws.addEventListener('open', () => resolve({ ws, send })));
}

async function waitFor(send, sessionId, expression, timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const { result } = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    if (result.value) return;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}

mkdirSync(out, { recursive: true });
const { proc, profile, wsUrl } = await launch();
try {
  const { ws, send } = await connect(wsUrl);
  for (const shot of SHOTS) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Emulation.setDeviceMetricsOverride', { width: shot.width, height: shot.height, deviceScaleFactor: 2, mobile: false }, sessionId);
    // Same motion the user sees, without fades caught half-way.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
    await send('Page.enable', {}, sessionId);
    await send('Page.navigate', { url: `${base}/?${shot.query}&controls=0&latency=20` }, sessionId);
    // Done when the component is no longer busy scanning.
    await waitFor(send, sessionId, `!!document.querySelector('section[aria-busy="false"]')`);
    if (shot.click) {
      await send('Runtime.evaluate', { expression: `document.querySelector('${shot.click}')?.closest('button')?.click()` }, sessionId);
    }
    await sleep(400);
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
    writeFileSync(join(out, `${shot.name}.png`), Buffer.from(data, 'base64'));
    console.log(`docs/screenshots/${shot.name}.png`);
    await send('Target.closeTarget', { targetId });
  }
  ws.close();
} finally {
  // Wait for the browser to exit before removing its profile: it writes there until it does.
  await new Promise((resolve) => {
    proc.once('exit', resolve);
    proc.kill();
  });
  rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
}
