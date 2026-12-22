import { UP, STAGES } from './game.js';
import { fmt, clamp, V } from './util.js';

const $ = (id) => document.getElementById(id);
const ico = { snd: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9c1.5 2 1.5 4 0 6"/>', mus: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', shk: '<path d="M8 4h8v16H8z"/><path d="M4 8v8M20 8v8"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>' };
const _p = V();

export class UI {
  constructor() {
    this.bubT = 0; this.kick = 0;
    $('title').querySelector('h1').innerHTML = [...'BOGUŚ'].map((c) => `<span>${c}</span>`).join('');
    $('ups').innerHTML = UP.map((u, i) => `<button type="button" class="up" data-i="${i}"><span class="n">${u.name}</span><span class="lv"></span><span class="d">${u.desc}</span><span class="p"><span></span><kbd>${i + 1}</kbd></span></button>`).join('');
    this.ups = [...document.querySelectorAll('.up')].map((el) => ({ el, lv: el.querySelector('.lv'), p: el.querySelector('.p span'), key: '' }));
    $('mods').innerHTML = STAGES.map(() => '<i></i>').join('');
  }
  bind(game, audio, opts) {
    this.g = game; const stopKey = (el) => el.addEventListener('keydown', (e) => { if (e.code === 'Space') e.preventDefault(); });
    this.ups.forEach(({ el }, i) => { el.addEventListener('pointerdown', () => game.buy(i)); stopKey(el); el.addEventListener('keydown', (e) => { if (e.code === 'Enter') game.buy(i); }); });
    $('coffee').addEventListener('pointerdown', () => { if (!game.startTurbo()) audio.no(); }); stopKey($('coffee'));
    const tool = (k, label, on, fn) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<svg viewBox="0 0 24 24">${ico[k]}</svg>`; const set = (v) => { b.classList.toggle('no', !v); b.title = `${label}: ${v ? 'tak' : 'nie'}`; b.setAttribute('aria-label', b.title); }; set(on); b.addEventListener('click', () => { set(fn()); b.blur(); }); $('tools').append(b); return b; };
    this.sndB = tool('snd', 'Dźwięk (M)', !opts.muted, () => { opts.muted = !opts.muted; audio.setMuted(opts.muted); opts.save(); return !opts.muted; });
    tool('mus', 'Muzyka', opts.music, () => { opts.music = !opts.music; audio.setMusic(opts.music); opts.save(); return opts.music; });
    tool('shk', 'Wstrząsy ekranu', opts.shake, () => { opts.shake = !opts.shake; game.shakeK = opts.shake ? 1 : 0.15; opts.save(); return opts.shake; });
    tool('full', 'Pełny ekran', true, () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); return true; });
    $('again').onclick = () => { $('win').hidden = true; game.again(); }; $('stay').onclick = () => { $('win').hidden = true; game.stay(); };
  }
  ready(has) { $('go').textContent = has ? 'Kliknij, żeby grać dalej' : 'Kliknij, żeby zacząć'; $('title').classList.add('rdy'); $('fresh').hidden = !has; }
  start(x) {
    $('title').classList.remove('rdy'); $('title').classList.add('gone'); [...$('title').querySelectorAll('h1 span')].forEach((s, i) => { const d = i - 2 - (x - 0.5) * 2; s.style.transform = `translate(${d * 34}vw,${-30 - Math.random() * 60}vh) rotate(${d * 200 + 90}deg) scale(1.5)`; s.style.opacity = 0; }); setTimeout(() => $('title').remove(), 1000); this.hud(true);
  }
  hud(on) { $('hud').classList.toggle('off', !on); }
  say(s, t) { const b = $('bubble'); b.textContent = s; this.bubT = t; this.bubA = 0; }
  shout(a, b) { const e = $('shout'); e.children[0].textContent = a; e.children[1].textContent = b; e.getAnimations().forEach((x) => x.cancel()); e.animate([{ opacity: 0, transform: 'translate(-50%,0) scale(2.4) rotate(-7deg)' }, { opacity: 1, transform: 'translate(-50%,0) scale(.92) rotate(-3deg)', offset: 0.13 }, { opacity: 1, transform: 'translate(-50%,0) scale(1) rotate(-3deg)', offset: 0.2 }, { opacity: 1, transform: 'translate(-50%,-6%) scale(1.03) rotate(-2deg)', offset: 0.78 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.9)' }], { duration: 1500, easing: 'ease-out' }); }
  pop(el, s = 1.2, r = 0) { el.animate([{ transform: `scale(${s}) rotate(${r}deg)` }, { transform: 'scale(1)' }], { duration: 170, easing: 'cubic-bezier(.2,1.5,.4,1)' }); }
  cardPop() { const n = performance.now(); if (n - (this.cp || 0) > 70) { this.cp = n; this.pop($('bank'), 1.07); } }
  combo(n, m) { $('cN').textContent = n; $('cM').textContent = `kombo ×${String(m).replace('.', ',')}`; $('combo').classList.add('on'); $('cN').style.color = n >= 100 ? '#ff7a4a' : n >= 50 ? '#ffa94a' : n >= 25 ? '#ffd86a' : '#fff'; this.pop($('cN'), 1.18 + Math.min(0.3, n * 0.002), Math.random() * 12 - 6); }
  comboEnd() { $('combo').classList.remove('on'); }
  coffeeReady() { this.pop($('coffee'), 1.5); }
  turbo() {}
  boss(name) { this.bossName = name; $('stage').classList.toggle('boss', !!name); if (name) this.shout(name, 'klikaj, aż pęknie'); }
  stage(n, name) { this.shout(`Moduł ${n}/5 działa!`, name); }
  hintBuy() { this.ups.forEach(({ el }) => { if (el.classList.contains('ok')) el.classList.add('pulse'); }); }
  deny(i) { this.ups[i].el.animate([{ transform: 'translateX(-.4em)' }, { transform: 'translateX(.4em)' }, { transform: 'translateX(-.2em)' }, { transform: 'none' }], 180); }
  bought(i) { this.ups.forEach(({ el }) => el.classList.remove('pulse')); this.pop(this.ups[i].el, 1.22, -4); }
  win(s) { const m = Math.floor(s.time / 60), sec = String(Math.floor(s.time % 60)).padStart(2, '0'); $('stats').innerHTML = [['Czas', `${m}:${sec}`], ['Rozwalone rzeczy', fmt(s.kills)], ['Rozgniecione bugi', fmt(s.squashed)], ['Najlepsze kombo', fmt(s.best)], ['Zebrane karty', fmt(s.total)], ['Kliknięcia', fmt(s.clicks)]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); $('win').hidden = false; }

  update(g, dt) {
    const txt = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
    txt('cards', fmt(g.shown)); const s = g.s, B = g.boss;
    if (B || this.bossName) { txt('stName', this.bossName || ''); txt('stPct', ''); $('stBar').style.transform = `scaleX(${B ? clamp(B.hp / B.max) : 0})`; }
    else if (s.stage < 5) { const p = clamp(s.pts / g.need()); txt('stName', `Moduł ${s.stage + 1}: ${STAGES[s.stage].name}`); txt('stPct', Math.floor(p * 100) + '%'); $('stBar').style.transform = `scaleX(${p})`; }
    else { txt('stName', s.done ? 'Wielki Komputer działa' : 'Naciśnij guzik!'); txt('stPct', ''); $('stBar').style.transform = 'scaleX(1)'; }
    if (this.ms !== s.stage) { this.ms = s.stage; [...$('mods').children].forEach((e, i) => { e.className = i < s.stage ? 'on' : i === s.stage ? 'now' : ''; }); }
    this.ups.forEach((u, i) => { const L = s.lv[UP[i].id], c = g.cost(UP[i]), ok = s.cards >= c, key = `${L}|${ok}|${c}`; if (key === u.key) return; if (ok && !u.key.includes('true') && u.key) this.pop(u.el, 1.08); u.key = key; u.el.classList.toggle('ok', ok); u.el.classList.toggle('max', c === Infinity); u.lv.textContent = L || ''; u.p.textContent = c === Infinity ? 'maks.' : fmt(c); });
    $('cT').style.transform = `scaleX(${clamp(g.comboT / 2.8)})`; const cf = g.turbo > 0 ? g.turbo / g.turboMax : g.coffee; $('cofFill').setAttribute('y', 60 - cf * 40); $('cofFill').setAttribute('fill', g.turbo > 0 ? '#ff8a2a' : '#8a4a26'); const rdy = g.coffee >= 1 && g.turbo <= 0; if (rdy !== this.rdy) { this.rdy = rdy; $('coffee').classList.toggle('rdy', rdy); } txt('cofL', g.turbo > 0 ? 'Turbo!' : rdy ? 'Spacja!' : 'Kawa');
    // dymek przy głowie Bogusia
    const b = $('bubble'); this.bubT -= dt; this.bubA = clamp((this.bubA || 0) + (this.bubT > 0 ? dt * 9 : -dt * 7)); if (this.bubA > 0) { g.bogus.head(_p).project(g.camera); const x = clamp((_p.x * 0.5 + 0.5) * innerWidth, 170, innerWidth - 170), y = clamp((-_p.y * 0.5 + 0.5) * innerHeight, 150, innerHeight), k = this.bubA < 1 && this.bubT > 0 ? 0.6 + this.bubA * 0.45 : 0.9 + this.bubA * 0.1; b.style.transform = `translate(${x}px,${y}px) translate(-72%,-125%) scale(${k})`; } b.style.opacity = this.bubA;
  }
}
