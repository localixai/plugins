// The film: shut, opened, every step, the last picture held. Each frame is asked for by its time, so the speed of the
// machine changes nothing, and frames are taken in several tabs at once.
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const SIZES = {
  feed: { width: 800, height: 800, scale: 1.35, feed: true, gif: 720 },
  tall: { width: 720, height: 1280, scale: 1.5, feed: true, gif: 540 },
  wide: { width: 1280, height: 800, scale: 1.5, feed: false, gif: 960 },
};
const FPS = 30;
const smooth = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

export async function film(chrome, file, out, { size, theme = 'dark', tabs = 3 }) {
  const s = SIZES[size];
  const pages = await Promise.all(Array.from({ length: tabs }, async () => {
    const page = await chrome.page(pathToFileURL(file).href, s);
    await page.ask(`window.explain.theme('${theme}'); window.explain.film(${s.feed})`);
    return page;
  }));
  const length = await pages[0].ask('window.explain.length');
  const [shut, opening, hold] = [0.9, 1.4, 1.8];
  const total = Math.round((shut + opening + length + hold) * FPS);
  const stateAt = (f) => {
    const time = f / FPS;
    const open = smooth(Math.max(0, Math.min(1, (time - shut) / opening)));
    // It turns only while it opens: a still ground keeps the words steady and the GIF small.
    return JSON.stringify({ open, yaw: 9 * (1 - open), pitch: 0, focus: null, t: time < shut + opening ? -1 : Math.min(length - 0.001, time - shut - opening) });
  };
  const coder = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ended = new Promise((done, fail) => {
    coder.on('error', () => fail(new Error('ffmpeg is needed for a film: brew install ffmpeg, or your system\'s package')));
    coder.on('close', (code) => (code ? fail(new Error(`ffmpeg ended with ${code}`)) : done()));
  });
  coder.stdin.on('error', () => {});
  let shot = null;
  let before = '';
  for (let f = 0; f < total; f += tabs) {
    const batch = pages.map((_, i) => f + i).filter((n) => n < total).map(stateAt);
    const taken = await Promise.race([ended.then(() => []), Promise.all(batch.map(async (state, i) => {
      if (state === (i ? batch[i - 1] : before)) return null;
      await pages[i].ask(`window.explain.show(${state})`);
      return pages[i].shot({ format: 'jpeg', quality: 94 });
    }))]);
    before = batch.at(-1);
    for (const frame of taken) {
      shot = frame || shot;
      if (!coder.stdin.write(shot)) await Promise.race([ended, new Promise((go) => coder.stdin.once('drain', go))]);
    }
  }
  coder.stdin.end();
  await ended;
  await Promise.all(pages.map((p) => p.close()));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}.mp4`, '-vf', `fps=15,scale=${s.gif}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, `${out}.gif`]);
  return total / FPS;
}
