/* Blue-Hoodie Grandpa Studio — Shared Scroll-Driven Controller (Double-Buffered)
 * Handles:
 *  - Top progress bar
 *  - Smooth requestAnimationFrame scroll-scrubbed VP9 alpha video (no snapping!)
 *  - Double-buffered A/B <video> crossfade on pose switch (zero reload flash / teleport)
 *  - Per-section humorous speech bubble (`data-say`)
 *  - Interactive Pose Lab buttons (`.pose-btn`)
 */
(function () {
  const stage = document.querySelector('.stage');
  const primaryVideo = document.getElementById('grandpa');
  const bubble = document.getElementById('bubble');
  const bar = document.getElementById('bar');
  const sections = Array.from(document.querySelectorAll('main section'));
  const poseButtons = Array.from(document.querySelectorAll('.pose-btn[data-pose]'));

  if (!stage || !primaryVideo || !bubble || !bar || sections.length === 0) return;

  // Create a hidden standby <video> for seamless A/B crossfading (no HTML edits needed)
  const secondaryVideo = document.createElement('video');
  secondaryVideo.muted = true;
  secondaryVideo.playsInline = true;
  secondaryVideo.preload = 'auto';
  stage.appendChild(secondaryVideo);

  // Give .stage a matching aspect-ratio box so absolute-positioned A/B layers align cleanly
  if (!stage.style.width) {
    stage.style.aspectRatio = '640 / 832';
  }

  let activeLayer = primaryVideo;
  let standbyLayer = secondaryVideo;
  activeLayer.classList.add('is-active');

  const basePath = document.body.dataset.poseBase || 'assets/poses/';
  const fallbackPose = document.body.dataset.poseFallback || 'explain-point-thumbsup';

  let targetProgress = 0;
  let currentProgress = 0;
  let activePose = fallbackPose;
  let pendingPose = null;
  let manualPoseLock = false;
  let availablePoses = new Set([fallbackPose]);

  function poseUrl(poseId) {
    return `${basePath}${poseId}.webm`;
  }

  function setBubbleText(text) {
    if (!text) return;
    if (bubble.textContent !== text) {
      bubble.textContent = text;
    }
    bubble.classList.add('on');
  }

  function desiredTimeFor(videoEl) {
    if (!videoEl.duration) return 0;
    // Full ping-pong range (0..96%) gives expressive, balanced motion across the page
    // without snapping at section boundaries.
    const usable = Math.max(0.5, videoEl.duration * 0.96);
    return currentProgress * usable;
  }

  function promoteStandby(poseId, isManual) {
    const outgoing = activeLayer;
    const incoming = standbyLayer;

    // Keep outgoing solid underneath (opacity: 1, z-index: 1) so combined opacity never dips below 1.0!
    outgoing.classList.remove('is-active');
    outgoing.classList.add('is-base');
    if (!isManual) outgoing.pause();

    incoming.classList.remove('is-base');
    // Force reflow so opacity transitions cleanly from 0 -> 1 on top (z-index: 2)
    void incoming.offsetWidth;
    incoming.classList.add('is-active');

    activeLayer = incoming;
    standbyLayer = outgoing;
    activePose = poseId;
    pendingPose = null;

    // Only clear outgoing layer after incoming has reached full opacity
    window.setTimeout(() => {
      if (outgoing !== activeLayer) {
        outgoing.classList.remove('is-base');
      }
    }, 380);

    if (isManual) {
      activeLayer.loop = true;
      activeLayer.play().catch(() => {});
    } else {
      activeLayer.loop = false;
    }
  }

  function switchPose(poseId, isManual = false) {
    const resolved = availablePoses.has(poseId) ? poseId : fallbackPose;
    if (isManual) {
      manualPoseLock = true;
    } else if (manualPoseLock) {
      return;
    }

    poseButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.pose === resolved ? 'true' : 'false');
    });

    if (resolved === activePose) {
      if (isManual) {
        activeLayer.loop = true;
        activeLayer.play().catch(() => {});
      }
      return;
    }
    if (resolved === pendingPose) return;
    pendingPose = resolved;

    const target = standbyLayer;
    target.pause();
    target.loop = isManual;

    const onReady = () => {
      if (pendingPose !== resolved) return;
      if (isManual) {
        target.currentTime = 0;
        promoteStandby(resolved, true);
        return;
      }
      // Seek FIRST while invisible so there is zero 0.0s -> mid-clip teleport!
      const t = desiredTimeFor(target);
      const onSeeked = () => {
        if (pendingPose !== resolved) return;
        promoteStandby(resolved, false);
      };
      target.addEventListener('seeked', onSeeked, { once: true });
      if (Math.abs(target.currentTime - t) < 0.02) {
        target.removeEventListener('seeked', onSeeked);
        promoteStandby(resolved, false);
      } else {
        target.currentTime = t;
      }
    };

    const nextSrc = poseUrl(resolved);
    if (target.dataset.loadedPose === resolved && target.readyState >= 1) {
      onReady();
      return;
    }

    target.dataset.loadedPose = resolved;
    target.addEventListener('loadedmetadata', onReady, { once: true });
    target.addEventListener(
      'error',
      () => {
        if (pendingPose === resolved) pendingPose = null;
      },
      { once: true }
    );
    target.src = nextSrc;
    target.load();
  }

  // Mark initial primary video pose
  primaryVideo.dataset.loadedPose = fallbackPose;

  // Load poses.json if available to enable only confirmed WebM poses
  fetch(`${basePath}poses.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data || !data.poses) return;
      availablePoses = new Set(Object.keys(data.poses));
      poseButtons.forEach((btn) => {
        const pid = btn.dataset.pose;
        if (pid && !availablePoses.has(pid)) {
          btn.disabled = true;
          btn.title = '準備中のポーズです';
        }
      });
      onScroll();
    })
    .catch(() => {
      onScroll();
    });

  const hasParticleHero = document.body.dataset.particleHero === 'true';
  const heroSection = hasParticleHero ? sections[0] : null;

  let activeSection = sections[0];
  function onScroll() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    bar.style.width = `${p * 100}%`;
    targetProgress = p;

    if (heroSection) {
      const inHero = window.scrollY < heroSection.offsetHeight * 0.48;
      document.body.classList.toggle('in-hero', inHero);
    }

    const probeY = window.scrollY + window.innerHeight * 0.42;
    let nextSection = sections[0];
    for (const sec of sections) {
      if (sec.offsetTop <= probeY) nextSection = sec;
    }

    if (nextSection !== activeSection) {
      activeSection = nextSection;
      manualPoseLock = false;
      if (activeSection.dataset.say) {
        setBubbleText(activeSection.dataset.say);
      }
      if (activeSection.dataset.pose) {
        switchPose(activeSection.dataset.pose, false);
      }
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  if (activeSection.dataset.say) {
    setBubbleText(activeSection.dataset.say);
  }
  onScroll();

  // Responsive, fine-grained scrub loop (lerp 0.09, threshold 0.018s)
  function tick() {
    currentProgress += (targetProgress - currentProgress) * 0.09;
    if (!manualPoseLock && activeLayer.readyState >= 1 && activeLayer.duration) {
      const targetTime = desiredTimeFor(activeLayer);
      if (Math.abs(activeLayer.currentTime - targetTime) > 0.018) {
        activeLayer.currentTime = targetTime;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Interactive Pose Lab buttons
  poseButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.pose;
      const say = btn.dataset.say;
      if (!pid || btn.disabled) return;
      switchPose(pid, true);
      if (say) setBubbleText(say);
    });
  });
})();
