/* Blue 3D Volumetric Particle Grandpa Hero Renderer (Minimal + Hover Light-Wave)
 * Inspired by 21st.dev/@movin/components/particle-agent — zero external libraries.
 * Renders the exact bust silhouette of our blue-hoodie grandpa (`grandpa-particles.json`)
 * in luminous cobalt / electric-sky / ice-blue particles with:
 *   - Calm front-facing posture (no side-to-side head turning)
 *   - Traveling luminous blue light waves & ripples whenever the cursor hovers/glides over it
 */
(function () {
  const canvas = document.getElementById('grandpa-particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  const dataUrl = canvas.dataset.src || 'assets/data/grandpa-particles.json';
  const heroSection = document.getElementById('top');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let particles = [];
  let isHeroVisible = true;

  // Fixed front-facing bust posture (no left/right cursor turning)
  const rotY = 0;
  const rotX = 0;

  // Hover pointer state in canvas-local CSS pixels + traveling ripple ring buffer
  let pointerX = -9999;
  let pointerY = -9999;
  let hoverActive = 0;
  let targetHover = 0;
  let lastRippleTime = 0;
  let lastRippleX = -9999;
  let lastRippleY = -9999;
  const ripples = []; // { x, y, birth, strength }
  const MAX_RIPPLES = 8;
  const RIPPLE_LIFE = 1.6; // seconds

  let cssW = 0;
  let cssH = 0;
  let dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize, { passive: true });
  resize();

  function spawnRipple(lx, ly, strength = 1.0) {
    if (reducedMotion) return;
    ripples.push({ x: lx, y: ly, birth: performance.now() * 0.001, strength });
    if (ripples.length > MAX_RIPPLES) {
      ripples.shift();
    }
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      if (reducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const inside = lx >= 0 && lx <= rect.width && ly >= 0 && ly <= rect.height;
      pointerX = lx;
      pointerY = ly;
      targetHover = inside ? 1 : 0;

      if (inside) {
        const nowSec = performance.now() * 0.001;
        const moveDist = Math.hypot(lx - lastRippleX, ly - lastRippleY);
        if (nowSec - lastRippleTime > 0.11 && moveDist > 18) {
          spawnRipple(lx, ly, Math.min(1.2, 0.55 + moveDist / 160));
          lastRippleTime = nowSec;
          lastRippleX = lx;
          lastRippleY = ly;
        }
      }
    },
    { passive: true }
  );

  // Also trigger a crisp ripple on click/tap inside the hero
  if (heroSection) {
    heroSection.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      if (lx >= 0 && lx <= rect.width && ly >= 0 && ly <= rect.height) {
        spawnRipple(lx, ly, 1.35);
      }
    });
  }

  window.addEventListener(
    'pointerleave',
    () => {
      targetHover = 0;
    },
    { passive: true }
  );

  // Pause rendering when hero scrolls out of view
  if (heroSection && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        isHeroVisible = entries.some((en) => en.isIntersecting);
      },
      { threshold: 0.02 }
    );
    io.observe(heroSection);
  }

  function buildFallbackParticles() {
    const out = [];
    for (let i = 0; i < 1800; i++) {
      const theta = Math.random() * Math.PI * 2;
      const isHead = i < 1200;
      if (isHead) {
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 0.42 + (Math.random() > 0.35 ? 0 : -Math.random() * 0.25);
        out.push({
          x: r * Math.sin(phi) * Math.cos(theta),
          y: -0.22 + r * Math.cos(phi) * 1.12,
          z: r * Math.sin(phi) * Math.sin(theta),
          rim: Math.random() * 0.9,
          seed: Math.random() * Math.PI * 2,
          size: 1.0 + Math.random() * 1.1,
        });
      } else {
        const tx = (Math.random() * 2 - 1) * 0.65;
        const ty = 0.25 + Math.random() * 0.65;
        out.push({
          x: tx,
          y: ty,
          z: Math.cos(tx * 2.0) * 0.22,
          rim: 0.4 + Math.random() * 0.5,
          seed: Math.random() * Math.PI * 2,
          size: 0.9 + Math.random() * 1.1,
        });
      }
    }
    return out;
  }

  fetch(dataUrl)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data || !Array.isArray(data.pts)) {
        particles = buildFallbackParticles();
        return;
      }
      particles = data.pts.map((p) => ({
        x: p[0],
        y: p[1],
        z: p[2],
        rim: p[3],
        seed: Math.random() * Math.PI * 2,
        size: 0.78 + p[3] * 1.15 + Math.random() * 0.45,
      }));
    })
    .catch(() => {
      particles = buildFallbackParticles();
    });

  function makeDotSprite(hexInner, hexMid) {
    const s = 32;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, hexInner);
    grad.addColorStop(0.38, hexMid);
    grad.addColorStop(1, 'rgba(37,99,235,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    return c;
  }

  const spriteDeep = makeDotSprite('rgba(96,165,250,0.92)', 'rgba(29,78,216,0.34)');
  const spriteMid = makeDotSprite('rgba(147,197,253,0.95)', 'rgba(59,130,246,0.38)');
  const spriteRim = makeDotSprite('rgba(240,249,255,1.0)', 'rgba(96,165,250,0.48)');
  const spriteWave = makeDotSprite('rgba(255,255,255,1.0)', 'rgba(125,211,252,0.72)');

  const startTime = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    if (!isHeroVisible || particles.length === 0 || cssW < 10) return;

    const nowSec = now * 0.001;
    const t = reducedMotion ? 0 : (now - startTime) * 0.001;

    // Prune expired ripples
    while (ripples.length > 0 && nowSec - ripples[0].birth > RIPPLE_LIFE) {
      ripples.shift();
    }

    hoverActive += (targetHover - hoverActive) * 0.08;

    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    ctx.clearRect(0, 0, cssW, cssH);

    const isMobile = cssW < 700;
    const cx = isMobile ? cssW * 0.5 : cssW * 0.52;
    const cy = isMobile ? cssH * 0.50 : cssH * 0.53;
    const baseScale = Math.min(cssW * (isMobile ? 0.44 : 0.44), cssH * (isMobile ? 0.46 : 0.44));
    const fov = 3.2;

    // Subtle deep cobalt ambient aura behind bust
    const aura = ctx.createRadialGradient(
      cx,
      cy - baseScale * 0.08,
      baseScale * 0.05,
      cx,
      cy,
      baseScale * 1.15
    );
    aura.addColorStop(0, `rgba(37,99,235,${0.16 + hoverActive * 0.06})`);
    aura.addColorStop(0.55, 'rgba(29,78,216,0.06)');
    aura.addColorStop(1, 'rgba(3,7,18,0)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, cssW, cssH);

    // Precompute active ripple radii for fast per-particle evaluation
    const activeRipples = ripples.map((rp) => {
      const age = nowSec - rp.birth;
      const lifeRatio = age / RIPPLE_LIFE;
      return {
        x: rp.x,
        y: rp.y,
        radius: 26 + age * 230,
        fade: Math.max(0, 1 - lifeRatio) * rp.strength,
        band: 46,
      };
    });

    ctx.globalCompositeOperation = 'lighter';

    const breathY = Math.sin(t * 1.25) * 0.022;
    const len = particles.length;
    const hoverRadius = isMobile ? 120 : 175;

    for (let i = 0; i < len; i++) {
      const p = particles[i];
      const driftX = Math.sin(t * 0.9 + p.seed) * 0.007;
      const driftY = Math.cos(t * 0.75 + p.seed) * 0.007;

      // Project base 3D point first
      const bx = p.x + driftX;
      const by = p.y + breathY + driftY;
      const bz = p.z;

      const x1 = bx * cosY - bz * sinY;
      const z1 = bx * sinY + bz * cosY;
      const y2 = by * cosX - z1 * sinX;
      const z2 = by * sinX + z1 * cosX;

      const persp = fov / (fov - z2);
      let sx = cx + x1 * baseScale * persp;
      let sy = cy + y2 * baseScale * persp;

      // Hover light-wave field: gentle undulating wave right around the cursor
      let waveGlow = 0;
      if (!reducedMotion && hoverActive > 0.01) {
        const dx = sx - pointerX;
        const dy = sy - pointerY;
        const d = Math.hypot(dx, dy);
        if (d < hoverRadius) {
          const falloff = 1 - d / hoverRadius;
          const ease = falloff * falloff;
          const ripplePhase = Math.sin(d * 0.075 - t * 6.5);
          const disp = ripplePhase * 7.5 * ease * hoverActive;
          const inv = d > 0.001 ? 1 / d : 0;
          sx += dx * inv * disp;
          sy += dy * inv * disp - ease * 3.5 * hoverActive;
          waveGlow += ease * (0.45 + 0.55 * Math.max(0, ripplePhase)) * hoverActive;
        }
      }

      // Expanding concentric ripples spawned along pointer path / click
      for (let rIdx = 0; rIdx < activeRipples.length; rIdx++) {
        const rp = activeRipples[rIdx];
        const dx = sx - rp.x;
        const dy = sy - rp.y;
        const d = Math.hypot(dx, dy);
        const delta = d - rp.radius;
        if (Math.abs(delta) < rp.band) {
          const crest = Math.cos((delta / rp.band) * (Math.PI * 0.5));
          const energy = crest * crest * rp.fade;
          const inv = d > 0.001 ? 1 / d : 0;
          const push = energy * 10.5;
          sx += dx * inv * push;
          sy += dy * inv * push;
          waveGlow += energy * 0.85;
        }
      }

      if (waveGlow > 1.2) waveGlow = 1.2;

      const depthBoost = Math.max(0, Math.min(1, (z2 + 0.35) * 1.15));
      let alpha = 0.18 + p.rim * 0.62 + depthBoost * 0.22 + waveGlow * 0.45;
      if (alpha > 1) alpha = 1;
      if (p.rim < 0.25 && waveGlow < 0.1) alpha *= 0.68;

      const drawSize =
        p.size * persp * (isMobile ? 2.4 : 2.95) * (1 + waveGlow * 0.62);
      const sprite =
        waveGlow > 0.38
          ? spriteWave
          : p.rim > 0.58
            ? spriteRim
            : depthBoost > 0.55
              ? spriteMid
              : spriteDeep;

      ctx.globalAlpha = alpha * (isMobile ? 0.64 : 0.86);
      ctx.drawImage(sprite, sx - drawSize / 2, sy - drawSize / 2, drawSize, drawSize);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  requestAnimationFrame(frame);
})();
