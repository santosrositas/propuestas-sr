/* =========================================================
   Red Ambiental — Interacción y Motion (Propuesta SR)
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
     Tema claro / oscuro con expansión circular (View Transitions)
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
    let ink = '16,21,32', acc = '0,61,165';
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
      const R = 170;
      ctx.beginPath();
      const hot = [];
      for (let i = 0; i < pts.length; i += 2) {
        let x = pts[i], y = pts[i + 1];
        const w = Math.sin(x * 0.011 + t * 0.0005) * Math.cos(y * 0.014 - t * 0.00042);
        const r = 0.65 + (w + 1) * 0.48;
        const dx = x - mx, dy = y - my;
        const dist = Math.hypot(dx, dy);
        if (power > 0.01 && dist < R) {
          let f = 1 - dist / R;
          f = f * f * (3 - 2 * f) * power;
          const push = f * 11 / (dist || 1);
          x += dx * push; y += dy * push;
          hot.push(x, y, r + f * 2.3, f);
          continue;
        }
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = `rgba(${ink},.15)`;
      ctx.fill();
      for (let i = 0; i < hot.length; i += 4) {
        ctx.beginPath();
        ctx.arc(hot[i], hot[i + 1], hot[i + 2], 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${acc},${(0.22 + hot[i + 3] * 0.68).toFixed(3)})`;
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
    setTimeout(ready, 1100);
    setTimeout(() => root.classList.remove('is-intro'), 1850);
  } else {
    requestAnimationFrame(ready);
  }

  /* ---------------------------------------------------------
     Hero: galería interactiva de 4 pilares
     --------------------------------------------------------- */
  const heroStage = $('[data-hero-stage]');
  if (heroStage) {
    const panes = $$('.hpane', heroStage);
    const activate = target => {
      panes.forEach(p => p.classList.toggle('is-active', p === target));
    };
    panes.forEach(pane => {
      pane.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') activate(pane); });
      pane.addEventListener('click', () => activate(pane));
      pane.addEventListener('focus', () => activate(pane));
    });
  }

  /* ---------------------------------------------------------
     Revelados al entrar + contadores tabulares
     --------------------------------------------------------- */
  function countUp(el) {
    const end = +el.dataset.count;
    const pre = el.dataset.prefix || '';
    const suf = el.dataset.suffix || '';
    const fmt = el.dataset.format === 'comma';
    const formatVal = n => pre + (fmt ? n.toLocaleString('en-US') : String(n)) + suf;
    if (reduce) { el.textContent = formatVal(end); return; }
    const t0 = performance.now(), dur = 1350;
    const step = now => {
      const p = clamp((now - t0) / dur);
      const val = Math.round(end * (1 - Math.pow(1 - p, 3)));
      el.textContent = formatVal(val);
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
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.1 });
    $$('[data-reveal]').forEach(el => io.observe(el));
  }

  /* ---------------------------------------------------------
     Botones magnéticos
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

    // Brillo radial siguiendo el cursor en tarjetas de servicio y métricas
    $$('.scard, .mcard').forEach(card => {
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
  let activeNav = navItems[0] || null;

  function movePill(el) {
    if (!pill || !el || !navLinksWrap) { if (pill) pill.style.setProperty('--po', 0); return; }
    const cr = navLinksWrap.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    pill.style.setProperty('--px', `${(r.left - cr.left).toFixed(1)}px`);
    pill.style.setProperty('--pw', `${r.width.toFixed(1)}px`);
    pill.style.setProperty('--po', 1);
  }

  navItems.forEach(item => {
    item.addEventListener('pointerenter', () => movePill(item));
  });
  if (navLinksWrap) {
    navLinksWrap.addEventListener('pointerleave', () => movePill(activeNav));
  }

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
    const open = () => {
      clearTimeout(closeT);
      closeDropdowns(dd);
      dd.classList.add('is-open');
      if (trig) trig.setAttribute('aria-expanded', 'true');
    };
    const close = () => {
      dd.classList.remove('is-open');
      if (trig) trig.setAttribute('aria-expanded', 'false');
    };
    dd.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(); });
    dd.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') closeT = setTimeout(close, 160);
    });
    if (trig) {
      trig.addEventListener('click', e => {
        e.stopPropagation();
        dd.classList.contains('is-open') ? close() : open();
      });
    }
  });
  d.addEventListener('click', e => {
    if (!(e.target instanceof Element) || !e.target.closest('[data-dd]')) closeDropdowns();
  });
  d.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeDropdowns();
      if (menuOpen) setMenu(false);
    }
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
     Flotilla: manifiesto palabra por palabra + convoy reactivo al scroll
     --------------------------------------------------------- */
  const promiseEl = $('[data-words]');
  if (promiseEl) {
    const words = promiseEl.textContent.trim().split(/\s+/);
    promiseEl.textContent = '';
    words.forEach((w, i) => {
      const sp = d.createElement('span');
      sp.className = 'w';
      sp.textContent = w;
      promiseEl.append(sp);
      if (i < words.length - 1) promiseEl.append(' ');
    });
  }

  const flotillaSec = $('#flotilla');
  let fpCur = 0.5, lastY = scrollY, scheduled = false;

  function onScrollFrame() {
    scheduled = false;
    const y = scrollY;
    const dy = y - lastY;
    const vh = innerHeight;

    // Barra flotante
    if (!menuOpen && nav) {
      if (y > 220 && dy > 4) { nav.classList.add('is-hidden'); closeDropdowns(); }
      else if (dy < -4 || y < 220) nav.classList.remove('is-hidden');
    }

    // Progreso de lectura (fallback si el navegador no soporta scroll-timeline)
    if (!supportsScrollTL && progressBar) {
      const max = d.documentElement.scrollHeight - vh;
      progressBar.style.setProperty('--progress', max > 0 ? clamp(y / max).toFixed(4) : 0);
    }

    // Flotilla: convoy + iluminación palabra por palabra
    let keepLoop = false;
    if (flotillaSec) {
      const r = flotillaSec.getBoundingClientRect();
      if (r.bottom > -120 && r.top < vh + 120) {
        const target = clamp((vh - r.top) / (vh + r.height));
        if (reduce) fpCur = 0.5;
        else {
          fpCur += (target - fpCur) * 0.14;
          if (Math.abs(target - fpCur) > 0.001) keepLoop = true;
          else fpCur = target;
        }
        flotillaSec.style.setProperty('--fp', fpCur.toFixed(4));

        if (promiseEl) {
          const pr = promiseEl.getBoundingClientRect();
          const p = reduce ? 1 : clamp((vh * 0.86 - pr.top) / (pr.height + vh * 0.34));
          const ws = promiseEl.children;
          const n = ws.length;
          for (let i = 0; i < n; i++) {
            const o = 0.20 + 0.80 * clamp(p * (n + 5) - i);
            ws[i].style.setProperty('--o', o.toFixed(3));
          }
        }
      }
    }

    lastY = y;
    if (keepLoop) { scheduled = true; requestAnimationFrame(onScrollFrame); }
  }

  function requestScroll() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(onScrollFrame); }
  }
  addEventListener('scroll', requestScroll, { passive: true });
  addEventListener('resize', () => { movePill(activeNav); requestScroll(); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => movePill(activeNav));
  addEventListener('load', () => { movePill(activeNav); requestScroll(); });
  requestScroll();

  /* ---------------------------------------------------------
     Carrusel de servicios en móvil
     --------------------------------------------------------- */
  $$('[data-car]').forEach(car => {
    const track = $('.car__track', car);
    const btns = $$('.car__btn', car);
    if (!track || !btns.length) return;
    const step = () => {
      const it = track.firstElementChild;
      return it ? it.offsetWidth + 14 : 300;
    };
    const sync = () => {
      btns.forEach(b => {
        if (+b.dataset.dir < 0) b.disabled = track.scrollLeft <= 4;
        else b.disabled = track.scrollLeft >= track.scrollWidth - track.clientWidth - 4;
      });
    };
    btns.forEach(b => b.addEventListener('click', () => {
      track.scrollBy({ left: +b.dataset.dir * step(), behavior: reduce ? 'auto' : 'smooth' });
    }));
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    addEventListener('resize', sync);
    sync();
  });

  /* ---------------------------------------------------------
     Operación: deck interactivo de 5 capítulos + auto-avance
     --------------------------------------------------------- */
  const opDeck = $('[data-op-deck]');
  if (opDeck) {
    const items = $$('[data-op-idx]', opDeck);
    const slides = $$('[data-op-slide]', opDeck);
    const dotsNav = $$('[data-op-dot]', opDeck);
    const counter = $('#opCounter');
    const prevBtn = $('[data-op-prev]', opDeck);
    const nextBtn = $('[data-op-next]', opDeck);
    const stage = $('#opStage');
    let idx = 0, timer = 0, paused = false, inView = false;

    function go(n, restartTimer = true) {
      idx = (n + items.length) % items.length;
      items.forEach((it, i) => {
        const on = i === idx;
        it.classList.toggle('is-active', on);
        it.setAttribute('aria-selected', String(on));
        // Reinicia animación de barra de progreso limpiamente
        const bar = $('.op__prog i', it);
        if (on && bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
      });
      slides.forEach((sl, i) => sl.classList.toggle('is-active', i === idx));
      dotsNav.forEach((dt, i) => dt.classList.toggle('is-active', i === idx));
      if (counter) counter.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
      if (restartTimer) schedule();
    }

    function schedule() {
      clearTimeout(timer);
      if (reduce || paused || !inView) return;
      timer = setTimeout(() => go(idx + 1, true), 6500);
    }

    items.forEach(it => {
      it.addEventListener('click', () => go(+it.dataset.opIdx));
      it.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(+it.dataset.opIdx); }
      });
    });
    dotsNav.forEach(dt => dt.addEventListener('click', () => go(+dt.dataset.opDot)));
    if (prevBtn) prevBtn.addEventListener('click', () => go(idx - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => go(idx + 1));

    // Swipe en el visor fotográfico
    if (stage) {
      let sx = null;
      stage.addEventListener('pointerdown', e => { sx = e.clientX; });
      stage.addEventListener('pointerup', e => {
        if (sx == null) return;
        const dx = e.clientX - sx; sx = null;
        if (Math.abs(dx) > 40) go(idx + (dx < 0 ? 1 : -1));
      });
    }

    opDeck.addEventListener('pointerenter', () => { paused = true; opDeck.classList.add('is-paused'); clearTimeout(timer); });
    opDeck.addEventListener('pointerleave', () => { paused = false; opDeck.classList.remove('is-paused'); schedule(); });
    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      opDeck.classList.toggle('is-paused', !inView || paused);
      inView ? schedule() : clearTimeout(timer);
    }, { threshold: 0.25 }).observe(opDeck);
  }

  /* ---------------------------------------------------------
     Mapa interactivo nacional (56 ubicaciones reales de Red Ambiental)
     --------------------------------------------------------- */
  const mapPinsEl = $('#mapPins');
  const mapDetail = $('#mapDetail');
  const mapFilters = $$('[data-map-filter]');
  const LOCATIONS = Array.isArray(window.RA_LOCATIONS) ? window.RA_LOCATIONS : [];

  if (mapPinsEl && LOCATIONS.length) {
    const ICONS = {
      domiciliaria: 'assets/compartidos/m_verde.svg',
      industrial: 'assets/compartidos/m_azul.svg',
      residuos: 'assets/compartidos/m_rojo.svg',
      cipres: 'assets/compartidos/m_amarillo.svg'
    };
    const LABELS = {
      domiciliaria: 'Domiciliaria',
      industrial: 'Industrial y comercial',
      residuos: 'Residuos peligrosos',
      cipres: 'CIPRES'
    };

    let activeFilter = null;
    let selectedCluster = null;

    function clusterLocations(list) {
      const clusters = [];
      const THRESH = 2.0; // porcentaje de proximidad en el SVG
      list.forEach(loc => {
        const hit = clusters.find(c => Math.hypot(c.x - loc.x, c.y - loc.y) < THRESH && (!activeFilter || c.tipo === loc.tipo));
        if (hit) {
          hit.items.push(loc);
        } else {
          clusters.push({ x: loc.x, y: loc.y, tipo: loc.tipo, items: [loc] });
        }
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
        <div class="mapa__detail-head">
          <span class="mapa__detail-title">${cluster.items.length > 1 ? `${cluster.items.length} unidades en esta zona` : LABELS[cluster.tipo]}</span>
        </div>
        <div class="mapa__detail-list">${rows}</div>
      `;
    }

    function renderPins() {
      const filtered = activeFilter ? LOCATIONS.filter(l => l.tipo === activeFilter) : LOCATIONS;
      const clusters = clusterLocations(filtered);
      mapPinsEl.innerHTML = '';
      selectedCluster = null;

      clusters.forEach(cl => {
        const btn = d.createElement('button');
        btn.type = 'button';
        btn.className = 'mpin';
        btn.style.setProperty('--x', `${cl.x}%`);
        btn.style.setProperty('--y', `${cl.y}%`);
        const title = cl.items.map(i => i.nombre).join(' · ');
        btn.setAttribute('aria-label', title);
        btn.title = title;
        btn.innerHTML = `<img src="${ICONS[cl.tipo]}" alt="" aria-hidden="true">${cl.items.length > 1 ? `<span class="mpin__badge">${cl.items.length}</span>` : ''}`;
        btn.addEventListener('click', () => {
          $$('.mpin.is-selected', mapPinsEl).forEach(p => p.classList.remove('is-selected'));
          btn.classList.add('is-selected');
          selectedCluster = cl;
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
     Video institucional: tilt 3D + visor lightbox (<dialog>)
     --------------------------------------------------------- */
  const videoTrigger = $('#videoTrigger');
  const videoDialog = $('#videoDialog');
  const videoStage = $('#videoStage');
  const videoClose = $('#videoClose');

  if (videoTrigger && mqFine.matches && !reduce) {
    videoTrigger.addEventListener('pointermove', e => {
      const r = videoTrigger.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      videoTrigger.style.setProperty('--ry', `${((x - 0.5) * 6).toFixed(2)}deg`);
      videoTrigger.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
      videoTrigger.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
      videoTrigger.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    });
    videoTrigger.addEventListener('pointerleave', () => {
      videoTrigger.style.removeProperty('--rx');
      videoTrigger.style.removeProperty('--ry');
    });
  }

  if (videoTrigger && videoDialog && videoStage) {
    videoTrigger.addEventListener('click', () => {
      const iframe = d.createElement('iframe');
      iframe.src = 'https://www.youtube-nocookie.com/embed/UJIawkm2024?autoplay=1&rel=0&playsinline=1';
      iframe.title = 'Video de Red Ambiental';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      videoStage.replaceChildren(iframe);
      videoDialog.showModal();
    });

    const closeVideo = () => {
      if (videoDialog.open) videoDialog.close();
    };
    if (videoClose) videoClose.addEventListener('click', closeVideo);
    videoDialog.addEventListener('click', e => {
      if (e.target === videoDialog || e.target === videoStage) closeVideo();
    });
    videoDialog.addEventListener('close', () => {
      videoStage.replaceChildren();
    });
  }

  /* ---------------------------------------------------------
     Aviso de cookies (persistente + reapertura desde el footer)
     --------------------------------------------------------- */
  const cookieBar = $('#cookieBar');
  const cookieOpen = $('#cookieOpen');
  const cookieAccept = $('#cookieAccept');
  const cookieReject = $('#cookieReject');

  if (cookieBar) {
    const decision = store.get('ra-cookies');
    if (!decision) {
      setTimeout(() => { cookieBar.hidden = false; }, 1400);
    }
    const save = val => {
      store.set('ra-cookies', val);
      cookieBar.hidden = true;
    };
    if (cookieAccept) cookieAccept.addEventListener('click', () => save('accepted'));
    if (cookieReject) cookieReject.addEventListener('click', () => save('rejected'));
    if (cookieOpen) cookieOpen.addEventListener('click', () => { cookieBar.hidden = false; });
  }
})();
