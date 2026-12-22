// Uruchamia grę w Chromium, odtwarza scenariusz i robi zrzuty. node scripts/shot.mjs <url> <scenariusz.mjs> <katalog>
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { globSync } from 'node:fs';
import path from 'node:path';
const [url, sc, out] = process.argv.slice(2);
const exe = globSync(process.env.HOME + '/.cache/ms-playwright/chromium-*/chrome-linux64/chrome')[0];
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text().slice(0, 600)); }); let died; const crash = new Promise((_, no) => { died = no; }); crash.catch(() => {});
p.on('pageerror', (e) => { errs.push(`pageerror: ${e.name} ${e.message} ${(e.stack || '').slice(0, 500)}`); died(new Error('błąd strony przy starcie')); });
await p.goto(url); 
try {
  await Promise.race([crash, p.waitForFunction(() => window.game && document.getElementById('title')?.classList.contains('rdy'), null, { timeout: 15000 })]);
  // Ręczny krok czasu: programowy renderer jest wolny, więc czas gry liczę sam.
  await p.evaluate(() => { game.manual = true; window.step = (s, draw = true) => { for (let i = 0; i < Math.round(s * 60); i++) game.tick(1 / 60); if (draw) { renderer.info.reset(); post.render(game.time, game.heat, 0); } }; window.scr = (o) => { const v = new THREE.Vector3(o.x, o.y ?? 0.5, o.z).project(game.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }; });
  const shot = async (n) => { await p.waitForTimeout(60); await p.screenshot({ path: path.join(out, n + '.png') }); };
  await (await import(pathToFileURL(path.resolve(sc)))).default({ p, shot, step: (s) => p.evaluate((x) => step(x), s) });
} catch (e) { errs.push('SCENARIUSZ: ' + e.message.slice(0, 500)); await p.screenshot({ path: path.join(out, 'fail.png') }).catch(() => {}); }
console.log(errs.length ? [...new Set(errs)].join('\n') : 'bez błędów w konsoli'); await b.close();
