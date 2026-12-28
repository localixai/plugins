// An installed Chrome or Edge without a window, driven over a pipe: no package to install and no port to open.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const MAC = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`);
const LINUX = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'];

function findChrome() {
  const paths = (process.env.PATH || '').split(delimiter);
  const all = [process.env.CHROME, ...MAC, ...LINUX.flatMap((n) => paths.map((p) => join(p, n)))];
  return all.find((p) => p && existsSync(p));
}

export async function openChrome() {
  const path = findChrome();
  if (!path) throw new Error('no Chrome or Edge found; install one, or name it in CHROME');
  const home = mkdtempSync(join(tmpdir(), 'explain-'));
  const child = spawn(path, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const waiting = new Map();
  const heard = new Set();
  let id = 0;
  let rest = '';
  const over = (why) => {
    for (const { fail } of waiting.values()) fail(new Error(why));
    waiting.clear();
  };
  child.on('error', (e) => over(`Chrome did not start: ${e.message}`));
  child.on('exit', () => over('Chrome ended'));
  child.stdio[3].on('error', () => over('Chrome ended'));
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    const parts = (rest + chunk).split('\0');
    rest = parts.pop();
    for (const part of parts) {
      const m = JSON.parse(part);
      if (!m.id) heard.forEach((f) => f(m));
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w?.fail(new Error(m.error.message));
      else w?.done(m.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++id, { done, fail });
    child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  });

  return {
    async page(url, { width, height, scale = 1, touch = false }) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true, width, height });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const say = (method, params) => send(method, params, sessionId);
      const errors = [];
      heard.add((m) => {
        if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      });
      await Promise.all([say('Runtime.enable'), say('Page.enable')]);
      const size = (w, h) => say('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: touch });
      await size(width, height);
      const ask = async (code) => {
        const r = await say('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      };
      await say('Page.navigate', { url });
      const until = Date.now() + 15000;
      while (!(await ask('document.body?.dataset.ready === "yes"').catch(() => false))) {
        if (errors.length || Date.now() > until) throw new Error(errors[0] || 'the page did not get ready in 15 seconds');
        await new Promise((go) => setTimeout(go, 25));
      }
      return {
        errors, ask, size, say,
        shot: async (options = { format: 'png' }) => Buffer.from((await say('Page.captureScreenshot', options)).data, 'base64'),
        close: () => send('Target.closeTarget', { targetId }),
      };
    },
    async close() {
      const gone = new Promise((done) => child.once('exit', done));
      send('Browser.close').catch(() => {});
      const late = setTimeout(() => child.kill('SIGKILL'), 3000);
      await gone;
      clearTimeout(late);
      rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
