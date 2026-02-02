(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  // =========================
  // Drawer
  // =========================
  const drawer = $('#drawer');
  const burger = $('#burger');
  const closeBtn = $('#drawerClose');

  const openDrawer = () => {
    if (!drawer) return;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    burger?.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };

  const closeDrawer = () => {
    if (!drawer) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    burger?.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };

  burger?.addEventListener('click', openDrawer);
  closeBtn?.addEventListener('click', closeDrawer);
  drawer?.addEventListener('click', (e) => { if (e.target === drawer) closeDrawer(); });

  // =========================
  // Fullpage engine — Card Stacking (B)
  // =========================
  const sections = $$('.fp__section');
  const dotsWrap = $('#fpDots');

  let index = 0;
  let locked = false;

  const DUR = reduceMotion ? 1 : 820;
  const WHEEL_THRESHOLD = 70;

  const clearState = (el) => {
    el.classList.remove('is-active', 'is-out-up', 'is-in-from-down');
  };

  const setActiveOnly = () => {
    sections.forEach((s, i) => {
      clearState(s);
      if (i === index) s.classList.add('is-active');
    });

    if (dotsWrap) {
      $$('.fpDot', dotsWrap).forEach((d, i) => d.classList.toggle('is-active', i === index));
    }
  };

  // =========================
  // Depth Layers (parallax + translateZ)
  // =========================
  const getActiveStage = () => {
    const activeSection = sections[index];
    if (!activeSection) return null;
    return activeSection.querySelector('[data-depth-stage]') || null;
  };

  const resetDepthTransforms = (stage) => {
    if (!stage) return;
    const layers = $$('[data-depth]', stage);
    layers.forEach(el => {
      const z = Number(el.getAttribute('data-depth') || '0');
      el.style.transform = `translate3d(0,0,${z}px)`;
    });
  };

  const scheduleDepthReset = () => {
    window.setTimeout(() => {
      resetDepthTransforms(getActiveStage());
      tx = 0;
      ty = 0;
      if (!rafDepth && !reduceMotion) rafDepth = requestAnimationFrame(tickDepth);
    }, reduceMotion ? 0 : DUR);
  };

  let px = 0, py = 0, tx = 0, ty = 0, rafDepth = 0;
  let idleT = 0;
  let lastMove = performance.now();

  const tickDepth = () => {
    rafDepth = 0;
    px += (tx - px) * 0.10;
    py += (ty - py) * 0.10;

    const stage = getActiveStage();
    if (!stage) return;

    const layers = $$('[data-depth]', stage);
    layers.forEach(el => {
      const z = Number(el.getAttribute('data-depth') || '0');
      const k = clamp(z / 120, 0, 1);
      const dx = px * 14 * k;
      const dy = py * 10 * k;

      el.style.transform = `translate3d(${dx}px, ${dy}px, ${z}px)`;
    });
  };

  const onPointer = (clientX, clientY) => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    tx = (clientX / w) * 2 - 1;
    ty = (clientY / h) * 2 - 1;
    lastMove = performance.now();
    if (!rafDepth && !reduceMotion) rafDepth = requestAnimationFrame(tickDepth);
  };

  window.addEventListener('mousemove', (e) => onPointer(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') return;
    onPointer(e.clientX, e.clientY);
  }, { passive: true });

  window.addEventListener('mouseleave', () => {
    tx = 0; ty = 0;
    if (!rafDepth && !reduceMotion) rafDepth = requestAnimationFrame(tickDepth);
  });

  const idleLoop = () => {
    if (reduceMotion) return;

    const now = performance.now();
    const idle = (now - lastMove) > 1200;

    if (idle) {
      idleT += 0.012;
      tx = Math.sin(idleT) * 0.18;
      ty = Math.cos(idleT * 0.9) * 0.14;
      if (!rafDepth) rafDepth = requestAnimationFrame(tickDepth);
    }

    requestAnimationFrame(idleLoop);
  };

  requestAnimationFrame(idleLoop);

  // =========================
  // Navigation (goto)
  // =========================
  const goto = (to) => {
    const nextIdx = clamp(to, 0, sections.length - 1);
    if (nextIdx === index) return;
    if (locked) return;
    if (drawer?.classList.contains('is-open')) return;

    locked = true;

    const from = index;
    const toI = nextIdx;

    const fromEl = sections[from];
    const toEl = sections[toI];

    sections.forEach(clearState);

    fromEl.classList.add('is-active', 'is-out-up');
    toEl.classList.add('is-in-from-down');

    void toEl.offsetHeight;

    toEl.classList.remove('is-in-from-down');
    toEl.classList.add('is-active');

    index = toI;

    if (dotsWrap) {
      $$('.fpDot', dotsWrap).forEach((d, i) => d.classList.toggle('is-active', i === index));
    }

    window.setTimeout(() => {
      setActiveOnly();
      locked = false;
    }, DUR);

    // ✅ update depth
    scheduleDepthReset();

    // ✅ Greta-like: update 3D chapter
    window.FX3D?.setChapter(index);
  };

  const next = () => goto(index + 1);
  const prev = () => goto(index - 1);

  // Build dots
  if (dotsWrap) {
    dotsWrap.innerHTML = '';
    sections.forEach((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fpDot' + (i === 0 ? ' is-active' : '');
      b.setAttribute('aria-label', `Секция ${i + 1}`);
      b.addEventListener('click', () => goto(i));
      dotsWrap.appendChild(b);
    });
  }

  // Click nav buttons
  $$('[data-goto]').forEach(el => {
    el.addEventListener('click', () => {
      const v = Number(el.getAttribute('data-goto') || '0');
      closeDrawer();
      goto(v);
    });
  });

  // Wheel accumulate
  let wheelAcc = 0;
  window.addEventListener('wheel', (e) => {
    if (locked) return;
    if (drawer?.classList.contains('is-open')) return;

    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) >= WHEEL_THRESHOLD) {
      if (wheelAcc > 0) next();
      else prev();
      wheelAcc = 0;
    }
  }, { passive: true });

  // Keyboard
  window.addEventListener('keydown', (e) => {
    if (locked) return;
    if (drawer?.classList.contains('is-open')) return;

    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault();
      next();
    }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      prev();
    }
    if (e.key === 'Home') { e.preventDefault(); goto(0); }
    if (e.key === 'End')  { e.preventDefault(); goto(sections.length - 1); }
  }, { passive: false });

  // Touch swipe
  let sy = 0, sx = 0, touchActive = false;
  window.addEventListener('touchstart', (e) => {
    if (!e.touches?.[0]) return;
    touchActive = true;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });

  window.addEventListener('touchend', (e) => {
    if (!touchActive) return;
    touchActive = false;

    const t = e.changedTouches?.[0];
    if (!t) return;

    const dx = t.clientX - sx;
    const dy = t.clientY - sy;

    if (Math.abs(dx) > Math.abs(dy)) return;
    if (dy < -60) next();
    if (dy >  60) prev();
  }, { passive: true });

  // init
  setActiveOnly();
  resetDepthTransforms(getActiveStage());

  // init 3D chapter
  window.FX3D?.setChapter(0);

  // =========================
  // Shine (hero)
  // =========================
  const shine = $('.heroSlide__shine');
  const setShine = (xPct, yPct) => {
    if (!shine) return;
    shine.style.setProperty('--sx', `${clamp(xPct, 0, 100)}%`);
    shine.style.setProperty('--sy', `${clamp(yPct, 0, 100)}%`);
  };

  const heroSection = sections[0];
  if (heroSection && shine && !reduceMotion) {
    heroSection.addEventListener('mousemove', (e) => {
      const r = heroSection.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      setShine(x, y);
    }, { passive: true });

    heroSection.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') return;
      const r = heroSection.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      setShine(x, y);
    }, { passive: true });

    heroSection.addEventListener('mouseleave', () => setShine(50, 40));
    heroSection.addEventListener('pointerleave', () => setShine(50, 40));
    setShine(50, 40);
  }

  // =========================
  // Tilt
  // =========================
  const tiltEls = $$('[data-tilt]');
  const tiltMaxX = 6;
  const tiltMaxY = 8;

  const applyTilt = (el, clientX, clientY) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dx = (clientX - cx) / (rect.width / 2);
    const dy = (clientY - cy) / (rect.height / 2);

    const ndx = clamp(dx, -1, 1);
    const ndy = clamp(dy, -1, 1);

    const rx = (-ndy * tiltMaxX);
    const ry = (ndx * tiltMaxY);
    el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-1px)`;
  };

  if (!reduceMotion) {
    tiltEls.forEach(el => {
      let active = false;

      const start = () => { active = true; el.classList.add('tilt--active'); };
      const end = () => { active = false; el.classList.remove('tilt--active'); el.style.transform = ''; };

      el.addEventListener('mouseenter', start);
      el.addEventListener('mouseleave', end);
      el.addEventListener('mousemove', (e) => applyTilt(el, e.clientX, e.clientY), { passive: true });

      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        start();
        applyTilt(el, e.clientX, e.clientY);
      });

      el.addEventListener('pointermove', (e) => {
        if (!active) return;
        if (e.pointerType !== 'touch') return;
        applyTilt(el, e.clientX, e.clientY);
      }, { passive: true });

      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });
  }

  // Year
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
