/**
 * Jaibhoomi Naturals — Ambient Sunlit Pollen Canvas
 * Lightweight DPR-capped particle drift that pauses off-screen and
 * respects prefers-reduced-motion.
 */
(function initPollenCanvas() {
  const canvas = document.getElementById('heroPollen');
  if (!canvas) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let rafId = null;
  let isVisible = true;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let motes = [];

  function createMote(randomY = true) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + 10,
      radius: 0.9 + Math.random() * 1.9,
      alpha: 0.14 + Math.random() * 0.34,
      vx: -0.12 + Math.random() * 0.34,
      vy: -(0.12 + Math.random() * 0.28),
      phase: Math.random() * Math.PI * 2,
      sway: 0.18 + Math.random() * 0.35,
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = width < 640 ? 18 : 34;
    if (motes.length !== targetCount) {
      motes = Array.from({ length: targetCount }, () => createMote(true));
    }
  }

  function tick(time) {
    if (!isVisible || motionQuery.matches) {
      rafId = null;
      return;
    }

    ctx.clearRect(0, 0, width, height);
    const t = time * 0.001;

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.x += m.vx + Math.sin(t * 0.8 + m.phase) * m.sway * 0.25;
      m.y += m.vy;

      if (m.y < -12) {
        motes[i] = createMote(false);
        continue;
      }
      if (m.x < -12) m.x = width + 10;
      if (m.x > width + 12) m.x = -10;

      const shimmer = 0.65 + 0.35 * Math.sin(t * 1.4 + m.phase);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(224, 184, 96, ${(m.alpha * shimmer).toFixed(3)})`;
      ctx.fill();
    }

    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (motionQuery.matches || !isVisible || rafId !== null) return;
    resize();
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    ctx.clearRect(0, 0, width, height);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      isVisible = Boolean(entries[0] && entries[0].isIntersecting);
      if (isVisible) start();
      else stop();
    },
    { threshold: 0.05 }
  );

  observer.observe(canvas);
  window.addEventListener('resize', resize, { passive: true });
  motionQuery.addEventListener('change', () => {
    if (motionQuery.matches) stop();
    else start();
  });

  resize();
  start();
})();
