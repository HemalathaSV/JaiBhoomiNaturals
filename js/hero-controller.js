/**
 * Jaibhoomi Naturals — Hero Walk-In & Transition Controller
 * Manages autoplay walk-in video, reduced-motion behavior, fallback states,
 * Skip/Replay controls, and smooth transition into the next section (#harvest).
 */
(function initHeroController() {
  const config = window.JAIBHOOMI_HERO_CONFIG || {};
  const heroEl = document.querySelector('[data-hero]');
  const videoEl = document.querySelector('[data-hero-video]');
  if (!heroEl || !videoEl) return;

  const skipBtn = heroEl.querySelector('[data-hero-skip]');
  const replayBtn = heroEl.querySelector('[data-hero-replay]');
  const scrollTriggers = document.querySelectorAll('[data-hero-scroll-trigger]');
  const wmCanvas = document.getElementById('heroWatermarkPatch');
  const wmCtx = wmCanvas ? wmCanvas.getContext('2d', { alpha: true }) : null;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const videoCfg = config.video || {};
  const brandCfg = config.brand || {};
  const overlayCfg = config.overlay || {};
  const transitionCfg = config.transition || {};

  let hasSettled = false;
  let hasFailed = false;
  let triedFallbackSrc = false;
  let failsafeTimer = null;
  let autoAdvanceTimer = null;
  let userInteractedWithTransition = false;
  let wheelLockUntil = 0;
  let wmLayout = null;
  let wmRafId = null;

  /* 1. Hydrate modular copy & asset paths from hero-config.js
     ------------------------------------------------------------------------ */
  function applyConfig() {
    if (overlayCfg.subtitleMode) {
      heroEl.dataset.subtitleMode = overlayCfg.subtitleMode;
    }

    const setText = (selector, value) => {
      if (!value) return;
      const el = heroEl.querySelector(selector);
      if (el) el.textContent = value;
    };

    setText('[data-hero-brand-name]', brandCfg.name);
    setText('[data-hero-brand-tagline]', brandCfg.tagline);
    setText('[data-hero-kannada]', brandCfg.kannadaSubtitle);
    setText('[data-hero-eyebrow]', overlayCfg.eyebrow);
    setText('[data-hero-subtitle]', overlayCfg.subtitle);
    setText('[data-hero-cta-label]', overlayCfg.ctaLabel);

    const logoEl = heroEl.querySelector('[data-hero-logo]');
    if (logoEl && brandCfg.logoSrc) {
      logoEl.src = brandCfg.logoSrc;
    }

    const notesEl = heroEl.querySelector('[data-hero-notes]');
    if (notesEl && overlayCfg.counterNotes) {
      const parts = overlayCfg.counterNotes.split('·').map((s) => s.trim()).filter(Boolean);
      notesEl.innerHTML = parts
        .map((part) => escapeHtml(part))
        .join(' <span aria-hidden="true">·</span> ');
    }

    // Sync video source if user updated config.video.src
    if (videoCfg.src) {
      const primarySource = videoEl.querySelector('source');
      if (primarySource && primarySource.getAttribute('src') !== videoCfg.src) {
        videoEl.src = videoCfg.src;
        videoEl.load();
      }
    }

    // Sync CTA href with transition target
    const ctaEl = heroEl.querySelector('[data-hero-cta]');
    if (ctaEl && transitionCfg.targetSelector && transitionCfg.targetSelector.startsWith('#')) {
      ctaEl.setAttribute('href', transitionCfg.targetSelector);
    }
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  /* 2. Hero State Machine (loading -> playing -> settled | fallback)
     ------------------------------------------------------------------------ */
  function revealChrome() {
    heroEl.classList.add('is-chrome-visible');
  }

  function clearFailsafe() {
    if (failsafeTimer) {
      window.clearTimeout(failsafeTimer);
      failsafeTimer = null;
    }
  }

  function clearAutoAdvance() {
    if (autoAdvanceTimer) {
      window.clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  }

  function scheduleAutoAdvance() {
    clearAutoAdvance();
    if (!transitionCfg.autoAdvanceOnEnd || userInteractedWithTransition) return;
    if (window.scrollY > 80) return;

    const delay = Number(transitionCfg.autoAdvanceDelayMs ?? 900);
    autoAdvanceTimer = window.setTimeout(() => {
      if (!userInteractedWithTransition && window.scrollY <= 80) {
        transitionToNextSection();
      }
    }, delay);
  }

  function enterFallbackState() {
    if (hasFailed) return;
    hasFailed = true;
    clearFailsafe();
    clearAutoAdvance();
    heroEl.dataset.state = 'fallback';
    if (skipBtn) skipBtn.hidden = true;
    if (replayBtn) replayBtn.hidden = true;
    revealChrome();
  }

  function settleAtCounter(pauseVideo = false) {
    if (hasSettled) return;
    hasSettled = true;
    clearFailsafe();

    if (pauseVideo && !videoEl.paused) {
      videoEl.pause();
    }

    heroEl.dataset.state = 'settled';
    if (skipBtn) skipBtn.hidden = true;
    if (replayBtn) replayBtn.hidden = false;
    revealChrome();
  }

  function seekToFinalFrame() {
    if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;
    videoEl.currentTime = Math.max(0, videoEl.duration - 0.05);
    videoEl.pause();
    videoEl.classList.add('is-ready');
    settleAtCounter(true);
    drawWatermarkPatch();
  }

  function resetToBeginning() {
    if (videoEl.readyState >= 1) {
      try {
        videoEl.currentTime = 0;
      } catch (_) {
        // Ignore seek errors before buffer is ready
      }
    }
  }

  function startPlayback() {
    clearAutoAdvance();
    hasSettled = false;
    hasFailed = false;
    heroEl.dataset.state = 'playing';
    videoEl.classList.add('is-ready');
    if (skipBtn) skipBtn.hidden = false;
    if (replayBtn) replayBtn.hidden = true;

    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.playbackRate = Number(videoCfg.playbackRate) || 1.0;
    resetToBeginning();

    if (videoEl.readyState >= 2) {
      startWatermarkLoop();
    }

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay blocked by browser power-saver or strict policy: show clean fallback
        enterFallbackState();
      });
    }
  }

  /* 2b. Live Feathered Gemini Watermark Patch
     ------------------------------------------------------------------------ */
  function syncWatermarkPatchLayout() {
    if (!wmCanvas || !wmCtx || videoCfg.hideGeminiWatermark === false) {
      if (wmCanvas) wmCanvas.style.display = 'none';
      return null;
    }

    const vw = videoEl.videoWidth || 1280;
    const vh = videoEl.videoHeight || 720;
    const cw = videoEl.clientWidth;
    const ch = videoEl.clientHeight;
    if (!cw || !ch) return null;

    const scale = Math.max(cw / vw, ch / vh);
    const drawnW = vw * scale;
    const drawnH = vh * scale;
    const offsetX = (cw - drawnW) / 2;
    const offsetY = (ch - drawnH) / 2;

    // Centered over the bottom-right Gemini sparkle (normalized 1280x720 coords)
    const dx = offsetX + 0.878 * drawnW;
    const dy = offsetY + 0.775 * drawnH;
    const dw = 0.088 * drawnW;
    const dh = 0.165 * drawnH;

    if (dx >= cw || dy >= ch || dx + dw <= 0 || dy + dh <= 0) {
      wmCanvas.style.display = 'none';
      return null;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    wmCanvas.style.display = 'block';
    wmCanvas.style.left = `${dx}px`;
    wmCanvas.style.top = `${dy}px`;
    wmCanvas.style.width = `${dw}px`;
    wmCanvas.style.height = `${dh}px`;
    wmCanvas.width = Math.max(1, Math.round(dw * dpr));
    wmCanvas.height = Math.max(1, Math.round(dh * dpr));
    wmCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { vw, vh, dw, dh };
  }

  function drawWatermarkPatch() {
    if (!wmCanvas || !wmCtx || videoCfg.hideGeminiWatermark === false) return;
    if (videoEl.readyState < 2 || hasFailed) return;

    if (!wmLayout) wmLayout = syncWatermarkPatchLayout();
    if (!wmLayout) return;

    const { vw, vh, dw, dh } = wmLayout;
    const sx = Math.round(0.792 * vw);
    const sy = Math.round(0.785 * vh);
    const sw = Math.round(0.088 * vw);
    const sh = Math.round(0.165 * vh);

    try {
      wmCtx.save();
      wmCtx.clearRect(0, 0, dw, dh);
      wmCtx.globalCompositeOperation = 'source-over';
      wmCtx.filter = 'blur(1.4px)';
      wmCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, dw, dh);
      wmCtx.filter = 'none';

      // Elliptical radial feather so the patch melts smoothly into surrounding leaves
      wmCtx.globalCompositeOperation = 'destination-in';
      wmCtx.translate(dw / 2, dh / 2);
      wmCtx.scale(1, dh / dw);
      const rOuter = dw * 0.5;
      const grad = wmCtx.createRadialGradient(0, 0, dw * 0.31, 0, 0, rOuter);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      wmCtx.fillStyle = grad;
      wmCtx.beginPath();
      wmCtx.arc(0, 0, rOuter, 0, Math.PI * 2);
      wmCtx.fill();
      wmCtx.restore();
    } catch (_) {
      // Ignore cross-origin canvas errors on restricted file:// origins
    }
  }

  function stopWatermarkLoop() {
    if (wmRafId !== null) {
      window.cancelAnimationFrame(wmRafId);
      wmRafId = null;
    }
  }

  function tickWatermarkPatch() {
    drawWatermarkPatch();
    if (!videoEl.paused && !videoEl.ended && !hasFailed) {
      wmRafId = window.requestAnimationFrame(tickWatermarkPatch);
    } else {
      wmRafId = null;
    }
  }

  function startWatermarkLoop() {
    if (videoCfg.hideGeminiWatermark === false) return;
    wmLayout = syncWatermarkPatchLayout();
    drawWatermarkPatch();
    if (wmRafId === null && !videoEl.paused && !videoEl.ended) {
      wmRafId = window.requestAnimationFrame(tickWatermarkPatch);
    }
  }

  /* 3. Video Lifecycle Events
     ------------------------------------------------------------------------ */
  videoEl.addEventListener('loadeddata', () => {
    videoEl.classList.add('is-ready');
    clearFailsafe();
    startWatermarkLoop();
  });

  videoEl.addEventListener('playing', () => {
    videoEl.classList.add('is-ready');
    if (!hasSettled) {
      heroEl.dataset.state = 'playing';
    }
    clearFailsafe();
    startWatermarkLoop();
  });

  videoEl.addEventListener('seeked', drawWatermarkPatch);
  videoEl.addEventListener('pause', () => {
    drawWatermarkPatch();
    stopWatermarkLoop();
  });

  window.addEventListener('resize', () => {
    wmLayout = syncWatermarkPatchLayout();
    drawWatermarkPatch();
  }, { passive: true });

  videoEl.addEventListener('timeupdate', () => {
    if (hasSettled) return;
    if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;

    const lead = Number(videoCfg.settleLeadSeconds ?? 0.45);
    if (videoEl.currentTime >= videoEl.duration - lead) {
      settleAtCounter(false);
    }
  });

  videoEl.addEventListener('ended', () => {
    settleAtCounter(true);
    drawWatermarkPatch();
    stopWatermarkLoop();
    scheduleAutoAdvance();
  });

  function handleVideoError() {
    if (!triedFallbackSrc && videoCfg.fallbackSrc && videoEl.currentSrc.indexOf(videoCfg.fallbackSrc.replace('./', '')) === -1) {
      triedFallbackSrc = true;
      videoEl.src = videoCfg.fallbackSrc;
      videoEl.load();
      startPlayback();
      return;
    }
    enterFallbackState();
  }

  videoEl.addEventListener('error', handleVideoError);
  const sources = videoEl.querySelectorAll('source');
  if (sources.length > 0) {
    sources[sources.length - 1].addEventListener('error', handleVideoError);
  }

  if (skipBtn) {
    skipBtn.addEventListener('click', () => {
      clearAutoAdvance();
      if (videoEl.readyState >= 1 && Number.isFinite(videoEl.duration)) {
        seekToFinalFrame();
      } else {
        settleAtCounter(true);
      }
    });
  }

  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      userInteractedWithTransition = false;
      startPlayback();
    });
  }

  /* 4. Smooth Transition to Next Section / 3D Slides (#harvest)
     ------------------------------------------------------------------------ */
  function transitionToNextSection(event) {
    const targetSelector = transitionCfg.targetSelector || '#harvest';
    const targetEl = document.querySelector(targetSelector);
    if (!targetEl) return;

    if (event) event.preventDefault();
    userInteractedWithTransition = true;
    clearAutoAdvance();

    window.dispatchEvent(
      new CustomEvent('jaibhoomi:hero-transition', {
        detail: { target: targetSelector, targetElement: targetEl },
      })
    );

    targetEl.scrollIntoView({
      behavior: motionQuery.matches ? 'auto' : 'smooth',
      block: 'start',
    });

    // Move keyboard focus safely after scroll begins without forcing a jump
    window.setTimeout(() => {
      targetEl.focus({ preventScroll: true });
    }, motionQuery.matches ? 0 : 450);
  }

  scrollTriggers.forEach((trigger) => {
    trigger.addEventListener('click', transitionToNextSection);
  });

  // Gentle downward wheel flick from top of hero glides into #harvest
  if (transitionCfg.wheelAssistFromTop) {
    heroEl.addEventListener(
      'wheel',
      (e) => {
        if (motionQuery.matches) return;
        const now = Date.now();
        if (now < wheelLockUntil) return;
        if (window.scrollY <= 12 && e.deltaY > 28) {
          wheelLockUntil = now + 900;
          transitionToNextSection(e);
        }
      },
      { passive: false }
    );
  }

  // Keyboard ArrowDown / PageDown convenience while focused inside hero
  heroEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      transitionToNextSection(e);
    }
  });

  /* 5. Boot Sequence
     ------------------------------------------------------------------------ */
  applyConfig();

  const revealDelay = motionQuery.matches ? 0 : Number(overlayCfg.chromeRevealDelayMs ?? 350);
  window.setTimeout(revealChrome, revealDelay);

  failsafeTimer = window.setTimeout(() => {
    if (videoEl.readyState < 2 && !hasSettled) {
      enterFallbackState();
    }
  }, Number(videoCfg.loadTimeoutMs ?? 8000));

  startPlayback();
})();
