(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- one switch for all motion ---------- */
  const motionBtn = document.querySelector('[data-motion-toggle]');
  const motion = {
    held: false,
    listeners: [],
    set(held) {
      this.held = held;
      document.documentElement.classList.toggle('motion-held', held);
      if (motionBtn) {
        motionBtn.setAttribute('aria-pressed', String(held));
        motionBtn.firstChild.textContent = held ? 'Play' : 'Pause';
      }
      this.listeners.forEach((fn) => fn(held));
    },
  };
  if (motionBtn) motionBtn.addEventListener('click', () => motion.set(!motion.held));
  const css = getComputedStyle(document.documentElement);
  const token = (name) => css.getPropertyValue(name).trim();

  /* ---------- the point cloud ---------- */
  const fig = document.querySelector('.hero__cloud');
  const canvas = document.getElementById('cloud');
  const callout = document.getElementById('callout');
  const toggle = fig && fig.querySelector('[data-loop-toggle]');

  // Resolve theme colours (oklch tokens) to rgb through the canvas itself.
  const toRgb = (() => {
    const c = document.createElement('canvas').getContext('2d');
    return (v) => {
      c.fillStyle = '#000';
      c.fillStyle = v;
      c.fillRect(0, 0, 1, 1);
      const d = c.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2]];
    };
  })();

  // Small deterministic value noise, so the hills are the same on every visit.
  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    const u = smooth(xf), v = smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y) => {
    let f = 0, amp = 0.5, fr = 1;
    for (let i = 0; i < 5; i++) { f += amp * noise(x * fr, y * fr); fr *= 2.03; amp *= 0.5; }
    return f;
  };

  // Valley centre: the found cluster.
  const VX = 0.22, VZ = 0.08;
  const height = (x, z) => {
    let h = fbm(x * 2.2 + 3.1, z * 2.2 + 7.4) * 0.55;
    h += Math.max(0, 0.35 - Math.abs(z + 0.45 - x * 0.25)) * 0.9; // a ridge along the back
    const d = Math.hypot(x - VX, z - VZ);
    h -= Math.exp(-(d * d) / 0.035) * 0.22; // the valley
    return h;
  };

  let pts = null;
  const build = () => {
    const out = [];
    const nx = 150, nz = 96;
    let foundSum = [0, 0, 0], foundN = 0;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x = -1.25 + (2.5 * (i + hash(i, j) * 0.8)) / nx;
        const z = -0.8 + (1.6 * (j + hash(j, i) * 0.8)) / nz;
        const edge = Math.min(1, (1.25 - Math.abs(x)) * 4, (0.8 - Math.abs(z)) * 5);
        if (hash(i * 3.3, j * 1.7) > edge + 0.15) continue;
        const y = height(x, z);
        const found = Math.hypot(x - VX, z - VZ) < 0.085 && hash(i, j * 2) > 0.25;
        if (found) { foundSum[0] += x; foundSum[1] += y; foundSum[2] += z; foundN++; }
        out.push({ x, y, z, found });
      }
    }
    let lo = Infinity, hi = -Infinity;
    out.forEach((p) => { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); });
    out.forEach((p) => { p.t = (p.y - lo) / (hi - lo); });
    out.centre = foundN ? foundSum.map((s) => s / foundN) : [VX, 0, VZ];
    return out;
  };

  if (fig && canvas && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    const lo = toRgb(token('--point-lo'));
    const mid = toRgb(token('--point-mid'));
    const hi = toRgb(token('--point-hi'));
    const found = toRgb(token('--color-accent'));
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const ramp = (t) => (t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, (t - 0.5) * 2));

    pts = build();
    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    fig.parentElement.addEventListener('pointermove', (e) => {
      const r = fig.getBoundingClientRect();
      tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.12;
      tilt.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.06;
    });

    const draw = (time) => {
      const wide = w > 960;
      const cx = wide ? w * 0.66 : w * 0.5;
      const cy = wide ? h * 0.5 : h * 0.34;
      const scale = wide ? Math.min(w * 0.34, h * 0.66) : Math.min(w * 0.55, h * 0.42);
      const yaw = -0.55 + (time / 120000) * Math.PI * 2 * 0.25 + tilt.x; // a quarter turn swing per two minutes
      const pitch = 0.5 + tilt.y;
      const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sweep = ((time % 7000) / 7000) * 3.2 - 1.6; // passes every seven seconds
      const cam = 3.2;

      ctx.clearRect(0, 0, w, h);
      const project = (x, y, z) => {
        const rx = x * cyaw - z * syaw;
        const rz = x * syaw + z * cyaw;
        const ry = (y - 0.25) * 1.5;
        const py = ry * cp - rz * sp;
        const pz = ry * sp + rz * cp;
        const k = cam / (cam + pz);
        return [cx + rx * scale * k, cy - py * scale * k, k, rx];
      };

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const [sx, sy, k, rx] = project(p.x, p.y, p.z);
        if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
        const fade = Math.max(0, Math.min(1, (k - 0.72) * 2.6));
        const lift = Math.max(0, 1 - Math.abs(rx - sweep) / 0.09);
        let col;
        if (p.found) col = found;
        else col = mix(ramp(p.t), hi, lift * 0.85);
        const a = (p.found ? 0.95 : 0.35 + p.t * 0.5 + lift * 0.4) * fade;
        if (a <= 0.02) continue;
        const s = (p.found ? 2.1 : 1.1 + lift * 0.6) * k;
        ctx.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a.toFixed(3)})`;
        ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
      }

      if (callout) {
        const c = pts.centre;
        const [sx, sy] = project(c[0], c[1], c[2]);
        callout.style.transform = `translate(${(sx - 3.5).toFixed(1)}px, ${(sy - 7.5).toFixed(1)}px)`;
        callout.classList.add('is-on');
      }
    };

    const state = { seen: true, held: reduce.matches, raf: 0, t0: performance.now(), frozenAt: 3500 };
    const loop = (now) => {
      tilt.x += (tilt.tx - tilt.x) * 0.05;
      tilt.y += (tilt.ty - tilt.y) * 0.05;
      draw(now - state.t0);
      state.raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      const run = state.seen && !state.held && !reduce.matches;
      cancelAnimationFrame(state.raf);
      fig.classList.toggle('is-running', run);
      if (run) {
        state.t0 = performance.now() - state.frozenAt;
        state.raf = requestAnimationFrame(loop);
      } else {
        draw(state.frozenAt);
      }
      if (toggle) toggle.textContent = state.held ? 'Play' : 'Pause';
    };
    const remember = () => { state.frozenAt = performance.now() - state.t0; };

    const setHeld = (held) => { if (held && !state.held) remember(); state.held = held; sync(); };
    if (toggle) toggle.addEventListener('click', () => motion.set(!motion.held));
    motion.listeners.push(setHeld);
    new IntersectionObserver(([e]) => { if (!e.isIntersecting) remember(); state.seen = e.isIntersecting; sync(); }).observe(fig);
    reduce.addEventListener('change', () => { state.held = reduce.matches || motion.held; sync(); });
    new ResizeObserver(() => { resize(); if (!fig.classList.contains('is-running')) draw(state.frozenAt); }).observe(canvas);
    resize();
    sync();
  }

  /* ---------- project layers ---------- */
  const layers = document.querySelector('.layers');
  if (layers) {
    const rows = [...document.querySelectorAll('.index__row')];
    const empty = document.getElementById('project-empty');
    const apply = () => {
      const on = new Set([...layers.querySelectorAll('input:checked')].map((i) => i.value));
      let shown = 0;
      rows.forEach((r) => {
        const show = r.dataset.kind.split(' ').some((k) => on.has(k));
        r.classList.toggle('is-off', !show);
        if (show) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    };
    layers.addEventListener('change', apply);
    apply();
  }

  /* ---------- copy email ---------- */
  const copy = document.getElementById('copy-email');
  const status = document.getElementById('copy-status');
  if (copy && status) {
    let timer = 0;
    copy.addEventListener('click', async () => {
      const email = copy.dataset.email;
      try {
        await navigator.clipboard.writeText(email);
        status.textContent = 'Copied to your clipboard';
      } catch {
        status.textContent = email;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { status.textContent = ''; }, 3000);
    });
  }

  /* ---------- nav state ---------- */
  const nav = document.querySelector('.nav');
  const onScroll = () => nav && nav.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const links = new Map([...document.querySelectorAll('.nav__links a')].map((a) => [a.getAttribute('href').slice(1), a]));
  const spy = new IntersectionObserver((es) => es.forEach((e) => {
    const a = links.get(e.target.id);
    if (!a) return;
    if (e.isIntersecting) { links.forEach((l) => l.removeAttribute('aria-current')); a.setAttribute('aria-current', 'true'); }
  }), { rootMargin: '-45% 0px -50% 0px' });
  links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* ---------- game top-up demo ---------- */
  const topup = document.querySelector('[data-topup]');
  if (topup) {
    const stepBtns = [...topup.querySelectorAll('[data-step]')];
    const panels = [...topup.querySelectorAll('[data-panel]')];
    const gameBtns = [...topup.querySelectorAll('[data-game]')];
    const names = topup.querySelectorAll('[data-game-name]');
    const typed = topup.querySelector('[data-typed]');
    const pay = topup.querySelector('.topup__pay');
    const ID = typed ? typed.textContent : '';
    const st = { step: 0, game: 'Arena', timer: 0, typeTimer: 0, payTimer: 0, pausedUntil: 0 };
    const still = () => reduce.matches;

    const setGame = (g) => {
      st.game = g;
      gameBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.game === g)));
      names.forEach((n) => { n.textContent = g; });
    };
    const typeId = () => {
      clearInterval(st.typeTimer);
      if (!typed) return;
      if (still()) { typed.textContent = ID; return; }
      let n = 0; typed.textContent = '';
      st.typeTimer = setInterval(() => { n++; typed.textContent = ID.slice(0, n); if (n >= ID.length) clearInterval(st.typeTimer); }, 90);
    };
    const runPay = () => {
      clearTimeout(st.payTimer);
      if (!pay) return;
      pay.classList.remove('is-done');
      if (still()) { pay.classList.add('is-done'); return; }
      st.payTimer = setTimeout(() => pay.classList.add('is-done'), 1000);
    };
    const go = (n) => {
      st.step = n;
      stepBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.step) === n)));
      panels.forEach((p) => p.classList.toggle('is-on', Number(p.dataset.panel) === n));
      if (n === 1) typeId();
      if (n === 2) runPay();
    };
    const canRun = () => !still() && !motion.held && topup.classList.contains('is-live') && Date.now() > st.pausedUntil;
    const tick = () => {
      if (canRun()) {
        let n = (st.step + 1) % 4;
        if (n === 0) setGame(gameBtns[(gameBtns.findIndex((b) => b.dataset.game === st.game) + 1) % gameBtns.length].dataset.game);
        go(n);
      }
    };
    const hold = () => { st.pausedUntil = Date.now() + 9000; };
    stepBtns.forEach((b) => b.addEventListener('click', () => { hold(); go(Number(b.dataset.step)); }));
    gameBtns.forEach((b) => b.addEventListener('click', () => { hold(); setGame(b.dataset.game); setTimeout(() => go(1), still() ? 0 : 350); }));
    topup.addEventListener('pointerenter', hold);
    topup.addEventListener('focusin', hold);
    st.timer = setInterval(tick, 2800);
    go(0);
  }

  /* ---------- one platform, two countries ---------- */
  const cc = document.querySelector('[data-country]');
  if (cc) {
    const btns = [...cc.querySelectorAll('[data-cc-btn]')];
    const nodes = [...cc.querySelectorAll('[data-country-node]')];
    const cur = cc.querySelector('[data-cur]');
    const code = cc.querySelector('[data-cc]');
    let pickedUntil = 0;
    const show = (c) => {
      cc.dataset.cc = c;
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ccBtn === c)));
      nodes.forEach((n) => n.classList.toggle('is-on', n.dataset.countryNode === c));
      if (cur) cur.textContent = `Portal, prices in ${c === 'MY' ? 'RM' : 'PHP'}`;
      if (code) code.textContent = `API, country ${c}`;
    };
    btns.forEach((b) => b.addEventListener('click', () => { pickedUntil = Date.now() + 12000; show(b.dataset.ccBtn); }));
    setInterval(() => {
      if (reduce.matches || motion.held || !cc.classList.contains('is-live') || Date.now() < pickedUntil) return;
      show(cc.dataset.cc === 'MY' ? 'PH' : 'MY');
    }, 3600);
    show('MY');
  }

  /* ---------- one reveal ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));

  /* ---------- diagrams move only while on screen ---------- */
  const live = new IntersectionObserver((es) => es.forEach((e) => {
    e.target.classList.toggle('is-live', e.isIntersecting);
    if (e.isIntersecting) e.target.classList.add('is-in');
  }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('[data-live]').forEach((el) => live.observe(el));
})();
