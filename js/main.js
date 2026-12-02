/* =========================================================
   Red Ambiental — Motor Interactivo y Motion (Propuesta SR v2)
   Soporta las 13 páginas rediseñadas con 0 dependencias
   ========================================================= */
(() => {
  'use strict';

  const d = document;
  const root = d.documentElement;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = matchMedia('(hover: hover) and (pointer: fine)');
  const mqDark = matchMedia('(prefers-color-scheme: dark)');
  const supportsScrollTL = CSS.supports('(animation-timeline: scroll())');
  let reduce = mqReduce.matches;
  mqReduce.addEventListener('change', e => { reduce = e.matches; });

  window.RA_READY = true;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---------------------------------------------------------
     Tema claro / oscuro institucional (expansión circular)
     --------------------------------------------------------- */
  const themeBtn = $('.theme');
  const effectiveTheme = () => root.dataset.theme || (mqDark.matches ? 'dark' : 'light');

  function syncTheme() {
    if (themeBtn) themeBtn.setAttribute('aria-checked', String(effectiveTheme() === 'dark'));
    dots.recolor();
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
      const apply = () => {
        root.dataset.theme = next;
        store.set('ra-theme', next);
        syncTheme();
      };
      if (!d.startViewTransition || reduce) { apply(); return; }
      const r = themeBtn.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const t = d.startViewTransition(apply);
      t.ready.then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
          { duration: 720, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(() => {});
    });
  }
  mqDark.addEventListener('change', () => { if (!root.dataset.theme) syncTheme(); });

  /* ---------------------------------------------------------
     Canvas ambiental de puntos en el Hero
     --------------------------------------------------------- */
  const dots = (() => {
    const cv = $('.hero__dots');
    const hero = $('.hero');
    if (!cv || !hero || !cv.getContext) return { recolor() {} };
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, gap = 30, pts = [];
    let ink = '0,61,165', acc = '132,189,0';
    let mx = -9999, my = -9999, tx = -9999, ty = -9999, power = 0, targetPower = 0;
    let running = false, visible = true, raf = 0, t0 = performance.now();

    function recolor() {
      const cs = getComputedStyle(root);
      ink = cs.getPropertyValue('--dot-rgb').trim() || ink;
      acc = cs.getPropertyValue('--dot-acc-rgb').trim() || acc;
      if (!running) frame(performance.now(), true);
    }
    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight;
      if (!W || !H) return;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gap = W < 700 ? 24 : 30;
      pts = [];
      const ox = (W % gap) / 2 + gap / 2, oy = (H % gap) / 2 + gap / 2;
      for (let y = oy; y < H; y += gap) for (let x = ox; x < W; x += gap) pts.push(x, y);
      frame(performance.now(), true);
    }
    function frame(now, once) {
      const t = (now - t0) * (reduce ? 0.15 : 1);
      mx = lerp(mx, tx, 0.14); my = lerp(my, ty, 0.14);
      power = lerp(power, targetPower, 0.08);
      ctx.clearRect(0, 0, W, H);
      const R = 175;
      ctx.beginPath();
      const hot = [];
      for (let i = 0; i < pts.length; i += 2) {
        let x = pts[i], y = pts[i + 1];
        const w = Math.sin(x * 0.011 + t * 0.00055) * Math.cos(y * 0.014 - t * 0.00045);
        const r = 0.7 + (w + 1) * 0.5;
        const dx = x - mx, dy = y - my;
        const dist = Math.hypot(dx, dy);
        if (power > 0.01 && dist < R) {
          let f = 1 - dist / R;
          f = f * f * (3 - 2 * f) * power;
          const push = f * 12 / (dist || 1);
          x += dx * push; y += dy * push;
          hot.push(x, y, r + f * 2.5, f);
          continue;
        }
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = `rgba(${ink},.14)`;
      ctx.fill();
      for (let i = 0; i < hot.length; i += 4) {
        ctx.beginPath();
        ctx.arc(hot[i], hot[i + 1], hot[i + 2], 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${acc},${(0.28 + hot[i + 3] * 0.72).toFixed(3)})`;
        ctx.fill();
      }
      if (!once && running) raf = requestAnimationFrame(frame);
    }
    function start() { if (running || !visible || d.hidden) return; running = true; raf = requestAnimationFrame(frame); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(hero);
    d.addEventListener('visibilitychange', () => { d.hidden ? stop() : start(); });
    hero.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = cv.getBoundingClientRect();
      tx = e.clientX - r.left; ty = e.clientY - r.top;
      if (mx < -999) { mx = tx; my = ty; }
      targetPower = 1;
    });
    hero.addEventListener('pointerleave', () => { targetPower = 0; });
    new ResizeObserver(resize).observe(cv);
    recolor();
    return { recolor };
  })();

  syncTheme();

  /* ---------------------------------------------------------
     Intro -> listo
     --------------------------------------------------------- */
  let isReady = false;
  function ready() {
    if (isReady) return;
    isReady = true;
    root.classList.add('is-ready');
    initReveals();
  }
  if (root.classList.contains('is-intro')) {
    try { sessionStorage.setItem('ra-intro', '1'); } catch (e) {}
    setTimeout(ready, 1000);
    setTimeout(() => root.classList.remove('is-intro'), 1750);
  } else {
    requestAnimationFrame(ready);
  }

  /* ---------------------------------------------------------
     Cursor institucional personalizado (desktop fine pointer)
     --------------------------------------------------------- */
  if (mqFine.matches && !reduce) {
    const cur = d.createElement('div');
    cur.className = 'cursor';
    cur.setAttribute('aria-hidden', 'true');
    cur.innerHTML = '<span class="cursor__dot"></span><span class="cursor__ring"><em class="cursor__label"></em></span>';
    d.body.append(cur);
    d.body.classList.add('has-cursor');
    const dot = $('.cursor__dot', cur);
    const ring = $('.cursor__ring', cur);
    const label = $('.cursor__label', cur);
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;

    addEventListener('mousemove', e => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate3d(${mx}px,${my}px,0)`;
    }, { passive: true });
    addEventListener('mousedown', () => cur.classList.add('is-down'));
    addEventListener('mouseup', () => cur.classList.remove('is-down'));
    (function follow() {
      rx += (mx - rx) * 0.18;
      ry += (my - ry) * 0.18;
      ring.style.transform = `translate3d(${rx.toFixed(1)}px,${ry.toFixed(1)}px,0)`;
      requestAnimationFrame(follow);
    })();
    d.addEventListener('mouseover', e => {
      if (!(e.target instanceof Element)) return;
      const lbl = e.target.closest('[data-cursor]');
      const inter = e.target.closest('a, button, .sol-card, .icard, .mfilter, .hthumb');
      cur.classList.toggle('is-label', !!lbl);
      cur.classList.toggle('is-hover', !!inter && !lbl);
      label.textContent = lbl ? lbl.dataset.cursor : '';
    });
  }

  /* ---------------------------------------------------------
     Hero interactivo: 4 fotografías oficiales con dock
     --------------------------------------------------------- */
  const heroVisual = $('[data-hero-deck]');
  if (heroVisual) {
    const slides = $$('.hslide', heroVisual);
    const thumbs = $$('.hthumb', heroVisual);
    let hIdx = 0, hTimer = 0;

    function setHero(n) {
      hIdx = (n + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('is-active', i === hIdx));
      thumbs.forEach((t, i) => {
        t.classList.toggle('is-active', i === hIdx);
        t.setAttribute('aria-pressed', String(i === hIdx));
      });
    }
    function startHero() {
      clearInterval(hTimer);
      if (reduce) return;
      hTimer = setInterval(() => { if (!d.hidden) setHero(hIdx + 1); }, 4800);
    }
    thumbs.forEach((t, i) => {
      t.addEventListener('click', () => { setHero(i); startHero(); });
      t.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { setHero(i); startHero(); } });
    });
    startHero();
  }

  /* ---------------------------------------------------------
     Soluciones Sticky Split: sincroniza foto sticky con scroll y hover
     --------------------------------------------------------- */
  const solCards = $$('.sol-card');
  const solPhotos = $$('.sol-photo');
  if (solCards.length && solPhotos.length) {
    const activateSol = i => {
      solCards.forEach((c, idx) => c.classList.toggle('is-active', idx === i));
      solPhotos.forEach((p, idx) => p.classList.toggle('is-active', idx === i));
    };
    solCards.forEach((card, i) => {
      card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') activateSol(i); });
    });
    const solIO = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) activateSol(solCards.indexOf(e.target));
      });
    }, { rootMargin: '-35% 0px -45% 0px', threshold: 0.05 });
    solCards.forEach(c => solIO.observe(c));
  }

  /* ---------------------------------------------------------
     Revelados al entrar + contadores tabulares
     --------------------------------------------------------- */
  function countUp(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    const end = parseFloat(el.dataset.count);
    const pre = el.dataset.prefix || '';
    const suf = el.dataset.suffix || '';
    const fmt = el.dataset.format === 'comma';
    const formatVal = n => pre + (fmt ? Math.round(n).toLocaleString('en-US') : String(Math.round(n))) + suf;
    if (reduce || isNaN(end)) { el.textContent = formatVal(end); return; }
    const t0 = performance.now(), dur = 1350;
    const step = now => {
      const p = clamp((now - t0) / dur);
      el.textContent = formatVal(end * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function initReveals() {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        const el = e.target;
        el.classList.add('is-in');
        $$('[data-count]', el).forEach(countUp);
        if (el.matches('[data-count]')) countUp(el);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -5% 0px', threshold: 0.08 });
    $$('[data-reveal], [data-count]').forEach(el => io.observe(el));
  }

  /* ---------------------------------------------------------
     Botones magnéticos + brillo radial en tarjetas
     --------------------------------------------------------- */
  if (mqFine.matches) {
    $$('[data-magnetic]').forEach(el => {
      const k = parseFloat(el.dataset.magnetic) || 0.24;
      el.addEventListener('pointermove', e => {
        if (reduce) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) * k;
        const y = (e.clientY - (r.top + r.height / 2)) * k;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
      el.addEventListener('pointerleave', () => {
        const from = el.style.transform;
        if (!from) return;
        el.style.transform = '';
        el.animate([{ transform: from }, { transform: 'translate(0,0)' }], {
          duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)'
        });
      });
    });

    $$('.sol-card').forEach(card => {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`);
        card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`);
      });
    });
  }

  /* ---------------------------------------------------------
     Navegación: píldora deslizante, dropdowns, ocultar al bajar, menú móvil
     --------------------------------------------------------- */
  const nav = $('.nav');
  const navLinksWrap = $('.nav__links');
  const navItems = $$('[data-nav-link]');
  const pill = $('.nav__pill');
  const dds = $$('[data-dd]');
  const burger = $('.nav__burger');
  const menu = $('#menu');
  const progressBar = $('.nav__progress');
  let menuOpen = false;
  const activeNav = $('.nav__item.is-active') || navItems[0] || null;

  function movePill(el) {
    if (!pill || !el || !navLinksWrap) { if (pill) pill.style.setProperty('--po', 0); return; }
    const cr = navLinksWrap.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    pill.style.setProperty('--px', `${(r.left - cr.left).toFixed(1)}px`);
    pill.style.setProperty('--pw', `${r.width.toFixed(1)}px`);
    pill.style.setProperty('--po', 1);
  }
  navItems.forEach(item => item.addEventListener('pointerenter', () => movePill(item)));
  if (navLinksWrap) navLinksWrap.addEventListener('pointerleave', () => movePill(activeNav));

  function closeDropdowns(except = null) {
    dds.forEach(dd => {
      if (dd === except) return;
      dd.classList.remove('is-open');
      const trig = $('.nav__trigger', dd);
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
  }
  dds.forEach(dd => {
    const trig = $('.nav__trigger', dd);
    let closeT = 0;
    const open = () => { clearTimeout(closeT); closeDropdowns(dd); dd.classList.add('is-open'); if (trig) trig.setAttribute('aria-expanded', 'true'); };
    const close = () => { dd.classList.remove('is-open'); if (trig) trig.setAttribute('aria-expanded', 'false'); };
    dd.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(); });
    dd.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') closeT = setTimeout(close, 160); });
    if (trig) trig.addEventListener('click', e => { e.stopPropagation(); dd.classList.contains('is-open') ? close() : open(); });
  });
  d.addEventListener('click', e => {
    if (!(e.target instanceof Element) || !e.target.closest('[data-dd]')) closeDropdowns();
  });
  d.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeDropdowns(); if (menuOpen) setMenu(false); }
  });

  function setMenu(open) {
    menuOpen = open;
    if (burger) burger.setAttribute('aria-expanded', String(open));
    if (!menu) return;
    if (open) {
      menu.hidden = false;
      root.style.overflow = 'hidden';
      requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
    } else {
      menu.classList.remove('is-open');
      root.style.overflow = '';
      setTimeout(() => { if (!menuOpen) menu.hidden = true; }, reduce ? 0 : 650);
    }
  }
  if (burger) burger.addEventListener('click', () => setMenu(!menuOpen));
  if (menu) $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));

  /* ---------------------------------------------------------
     Loop de scroll: marquesina, flotilla sticky, clip-path impacto
     --------------------------------------------------------- */
  const promiseEl = $('[data-words]');
  if (promiseEl) {
    const words = promiseEl.textContent.trim().split(/\s+/);
    promiseEl.textContent = '';
    words.forEach((w, i) => {
      const sp = d.createElement('span');
      sp.className = 'w'; sp.textContent = w;
      promiseEl.append(sp);
      if (i < words.length - 1) promiseEl.append(' ');
    });
  }

  const ribbonTrack = $('.ribbon-track');
  const flotillaPin = $('#flotillaPin');
  const flotillaBox = $('#flotilla');
  const impactStage = $('#impactStage');
  let fpCur = 0.5, marqX = 0, vel = 0, lastY = scrollY;

  function rafLoop() {
    const y = scrollY;
    const dy = y - lastY;
    const vh = innerHeight;

    // Nav ocultar / mostrar
    if (!menuOpen && nav) {
      if (y > 220 && dy > 4) { nav.classList.add('is-hidden'); closeDropdowns(); }
      else if (dy < -4 || y < 220) nav.classList.remove('is-hidden');
    }

    // Progreso de lectura
    if (!supportsScrollTL && progressBar) {
      const max = d.documentElement.scrollHeight - vh;
      progressBar.style.setProperty('--progress', max > 0 ? clamp(y / max).toFixed(4) : 0);
    }

    // Marquesina reactiva a la velocidad del scroll
    if (ribbonTrack && !reduce) {
      const dY = clamp(dy, -50, 50);
      vel += (dY - vel) * 0.1;
      marqX += 0.65 + Math.abs(vel) * 0.35;
      const half = ribbonTrack.scrollWidth / 2;
      if (half > 0) {
        const x = ((marqX % half) + half) % half;
        ribbonTrack.style.transform = `translate3d(${(-x).toFixed(1)}px,0,0)`;
      }
    }

    // Flotilla sticky + palabra por palabra
    if (flotillaPin && flotillaBox) {
      const r = flotillaPin.getBoundingClientRect();
      if (r.bottom > -120 && r.top < vh + 120) {
        const span = Math.max(1, r.height - vh);
        const target = r.height > vh * 1.1 ? clamp(-r.top / span) : clamp((vh - r.top) / (vh + r.height));
        fpCur = reduce ? 0.5 : fpCur + (target - fpCur) * 0.14;
        flotillaBox.style.setProperty('--fp', fpCur.toFixed(4));

        if (promiseEl) {
          const p = reduce ? 1 : clamp((target - 0.05) / 0.65);
          const ws = promiseEl.children;
          const n = ws.length;
          for (let i = 0; i < n; i++) {
            const o = 0.22 + 0.78 * clamp(p * (n + 4) - i);
            ws[i].style.setProperty('--o', o.toFixed(3));
          }
        }
      }
    }

    // Clip-path expansivo en Impacto
    if (impactStage && !reduce) {
      const r = impactStage.parentElement.getBoundingClientRect();
      if (r.bottom > -100 && r.top < vh + 100) {
        const rp = clamp((vh - r.top) / (vh * 0.72));
        impactStage.style.setProperty('--cy', `${((1 - rp) * 6).toFixed(2)}%`);
        impactStage.style.setProperty('--cx', `${((1 - rp) * 5).toFixed(2)}%`);
        impactStage.style.setProperty('--cr', `${(34 - rp * 8).toFixed(1)}px`);
      }
    }

    lastY = y;
    requestAnimationFrame(rafLoop);
  }
  requestAnimationFrame(rafLoop);
  addEventListener('resize', () => movePill(activeNav));
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => movePill(activeNav));
  addEventListener('load', () => movePill(activeNav));

  /* ---------------------------------------------------------
     Operación: Cinema Command Deck (5 capítulos)
     --------------------------------------------------------- */
  const opSec = $('[data-op-deck]');
  if (opSec) {
    const pills = $$('[data-op-idx]', opSec);
    const slides = $$('[data-op-slide]', opSec);
    const prevBtn = $('[data-op-prev]', opSec);
    const nextBtn = $('[data-op-next]', opSec);
    const progBar = $('.op__progress i', opSec);
    const cinema = $('.op__cinema', opSec);
    let idx = 0, timer = 0, paused = false, inView = false;

    function go(n, restart = true) {
      idx = (n + pills.length) % pills.length;
      pills.forEach((p, i) => {
        p.classList.toggle('is-active', i === idx);
        p.setAttribute('aria-selected', String(i === idx));
      });
      slides.forEach((s, i) => s.classList.toggle('is-active', i === idx));
      if (progBar) { progBar.style.animation = 'none'; void progBar.offsetWidth; progBar.style.animation = ''; }
      if (restart) schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (reduce || paused || !inView) return;
      timer = setTimeout(() => go(idx + 1, true), 6500);
    }
    pills.forEach(p => p.addEventListener('click', () => go(+p.dataset.opIdx)));
    if (prevBtn) prevBtn.addEventListener('click', () => go(idx - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => go(idx + 1));
    if (cinema) {
      let sx = null;
      cinema.addEventListener('pointerdown', e => { sx = e.clientX; });
      cinema.addEventListener('pointerup', e => {
        if (sx == null) return;
        const dx = e.clientX - sx; sx = null;
        if (Math.abs(dx) > 40) go(idx + (dx < 0 ? 1 : -1));
      });
    }
    opSec.addEventListener('pointerenter', () => { paused = true; opSec.classList.add('is-paused'); clearTimeout(timer); });
    opSec.addEventListener('pointerleave', () => { paused = false; opSec.classList.remove('is-paused'); schedule(); });
    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      opSec.classList.toggle('is-paused', !inView || paused);
      inView ? schedule() : clearTimeout(timer);
    }, { threshold: 0.2 }).observe(opSec);
  }

  /* ---------------------------------------------------------
     Mapa interactivo nacional (56 unidades + arcos SVG animados)
     --------------------------------------------------------- */
  const mapPinsEl = $('#mapPins');
  const mapArcsEl = $('#mapArcs');
  const mapDetail = $('#mapDetail');
  const mapFilters = $$('[data-map-filter]');
  const LOCATIONS = Array.isArray(window.RA_LOCATIONS) ? window.RA_LOCATIONS : [];

  if (mapPinsEl && LOCATIONS.length) {
    const basePrefix = mapPinsEl.dataset.base || '';
    const ICONS = {
      domiciliaria: `${basePrefix}assets/compartidos/m_verde.svg`,
      industrial: `${basePrefix}assets/compartidos/m_azul.svg`,
      residuos: `${basePrefix}assets/compartidos/m_rojo.svg`,
      cipres: `${basePrefix}assets/compartidos/m_amarillo.svg`
    };
    const LABELS = {
      domiciliaria: 'Domiciliaria',
      industrial: 'Industrial y comercial',
      residuos: 'Residuos peligrosos',
      cipres: 'CIPRES'
    };
    let activeFilter = null;

    function clusterLocations(list) {
      const clusters = [];
      const THRESH = 2.1;
      list.forEach(loc => {
        const hit = clusters.find(c => Math.hypot(c.x - loc.x, c.y - loc.y) < THRESH && (!activeFilter || c.tipo === loc.tipo));
        if (hit) hit.items.push(loc);
        else clusters.push({ x: loc.x, y: loc.y, tipo: loc.tipo, items: [loc] });
      });
      return clusters;
    }

    function renderDetail(cluster) {
      if (!mapDetail) return;
      if (!cluster) {
        const total = activeFilter ? LOCATIONS.filter(l => l.tipo === activeFilter).length : LOCATIONS.length;
        const scope = activeFilter ? LABELS[activeFilter] : 'toda la República';
        mapDetail.innerHTML = `<span class="mapa__detail-title">${total} unidades operativas en ${scope}</span><span>Selecciona un marcador en el mapa para consultar la ubicación exacta.</span>`;
        return;
      }
      const rows = cluster.items.map(u => `
        <div class="mapa__detail-item">
          <span><strong>${u.nombre}</strong></span>
          <a href="${u.url}" target="_blank" rel="noopener noreferrer">
            <span>Google Maps</span>
            <svg aria-hidden="true"><use href="#i-arrow"/></svg>
          </a>
        </div>
      `).join('');
      mapDetail.innerHTML = `
        <span class="mapa__detail-title">${cluster.items.length > 1 ? `${cluster.items.length} unidades en esta zona` : LABELS[cluster.tipo]}</span>
        <div class="mapa__detail-list">${rows}</div>
      `;
    }

    function renderPins() {
      const filtered = activeFilter ? LOCATIONS.filter(l => l.tipo === activeFilter) : LOCATIONS;
      const clusters = clusterLocations(filtered);
      mapPinsEl.innerHTML = '';

      // Arcos de conexión desde Monterrey HQ hacia los hubs activos
      if (mapArcsEl) {
        const hx = 585.6, hy = 260.5;
        const paths = clusters
          .filter(c => Math.hypot(c.x * 10.34 - hx, c.y * 6.53 - hy) > 70)
          .slice(0, 14)
          .map(c => {
            const tx = c.x * 10.34, ty = c.y * 6.53;
            const mx = (hx + tx) / 2, my = Math.min(hy, ty) - 42;
            return `<path class="mapa__arc" d="M${hx.toFixed(1)},${hy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}"/>`;
          }).join('');
        mapArcsEl.innerHTML = paths;
      }

      clusters.forEach(cl => {
        const btn = d.createElement('button');
        btn.type = 'button';
        btn.className = 'mpin';
        btn.setAttribute('data-cursor', 'MAPA');
        btn.style.setProperty('--x', `${cl.x}%`);
        btn.style.setProperty('--y', `${cl.y}%`);
        const title = cl.items.map(i => i.nombre).join(' · ');
        btn.setAttribute('aria-label', title);
        btn.title = title;
        btn.innerHTML = `<img src="${ICONS[cl.tipo]}" alt="" aria-hidden="true">${cl.items.length > 1 ? `<span class="mpin__badge">${cl.items.length}</span>` : ''}`;
        btn.addEventListener('click', () => {
          $$('.mpin.is-selected', mapPinsEl).forEach(p => p.classList.remove('is-selected'));
          btn.classList.add('is-selected');
          renderDetail(cl);
        });
        mapPinsEl.append(btn);
      });
      renderDetail(null);
    }

    mapFilters.forEach(btn => {
      btn.addEventListener('click', () => {
        const tipo = btn.dataset.mapFilter;
        activeFilter = activeFilter === tipo ? null : tipo;
        mapFilters.forEach(b => {
          const on = b.dataset.mapFilter === activeFilter;
          b.classList.toggle('is-active', on);
          b.classList.toggle('is-dim', !!activeFilter && !on);
          b.setAttribute('aria-pressed', String(on));
        });
        renderPins();
      });
    });
    renderPins();
  }

  /* ---------------------------------------------------------
     Visor de video (<dialog>) + tilt 3D
     --------------------------------------------------------- */
  const videoDialog = $('#videoDialog');
  const videoStage = $('#videoStage');
  const videoClose = $('#videoClose');

  $$('.video__btn').forEach(vb => {
    if (mqFine.matches && !reduce) {
      vb.addEventListener('pointermove', e => {
        const r = vb.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        vb.style.setProperty('--ry', `${((x - 0.5) * 6).toFixed(2)}deg`);
        vb.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
        vb.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
        vb.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
      });
      vb.addEventListener('pointerleave', () => { vb.style.removeProperty('--rx'); vb.style.removeProperty('--ry'); });
    }
  });

  if (videoDialog && videoStage) {
    d.addEventListener('click', e => {
      if (!(e.target instanceof Element)) return;
      const trig = e.target.closest('[data-yt]');
      if (!trig) return;
      const id = trig.dataset.yt || 'UJIawkm2024';
      const iframe = d.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
      iframe.title = 'Video de Red Ambiental';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      videoStage.replaceChildren(iframe);
      videoDialog.showModal();
    });
    const closeVideo = () => { if (videoDialog.open) videoDialog.close(); };
    if (videoClose) videoClose.addEventListener('click', closeVideo);
    videoDialog.addEventListener('click', e => { if (e.target === videoDialog || e.target === videoStage) closeVideo(); });
    videoDialog.addEventListener('close', () => { videoStage.replaceChildren(); });
  }

  /* ---------------------------------------------------------
     Formularios de contacto y solicitud de información
     --------------------------------------------------------- */
  $$('.ra-form').forEach(form => {
    form.addEventListener('submit', e => {
      e.preventDefault();
      let msg = $('.ra-form__msg', form);
      if (!msg) {
        msg = d.createElement('p');
        msg.className = 'ra-form__msg';
        msg.setAttribute('role', 'status');
        form.append(msg);
      }
      msg.textContent = 'Solicitud registrada en esta propuesta demostrativa. Un asesor de Red Ambiental se pondrá en contacto contigo.';
      form.reset();
    });
  });

  /* ---------------------------------------------------------
     Aviso de cookies (persistente + reapertura desde footer)
     --------------------------------------------------------- */
  const cookieBar = $('#cookieBar');
  const cookieOpen = $('#cookieOpen');
  const cookieAccept = $('#cookieAccept');
  const cookieReject = $('#cookieReject');

  if (cookieBar) {
    const decision = store.get('ra-cookies');
    if (!decision) setTimeout(() => { cookieBar.hidden = false; }, 1200);
    const save = val => { store.set('ra-cookies', val); cookieBar.hidden = true; };
    if (cookieAccept) cookieAccept.addEventListener('click', () => save('accepted'));
    if (cookieReject) cookieReject.addEventListener('click', () => save('rejected'));
    if (cookieOpen) cookieOpen.addEventListener('click', () => { cookieBar.hidden = false; });
  }
})();
