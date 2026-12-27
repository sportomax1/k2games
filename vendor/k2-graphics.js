// Original, dependency-free rendering helpers for K2's vendored Three.js games.
// The sky environment is a low-resolution, prefiltered lighting source, not a
// captured photograph. Three.js generates the roughness mip levels (PMREM).
export function skyEnvironment(T, { top, horizon, ground, sun, direction }) {
  const w = 512, h = 256, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, new T.Color(top).getStyle());
  grad.addColorStop(.46, new T.Color(horizon).getStyle());
  grad.addColorStop(.5, new T.Color(horizon).getStyle());
  grad.addColorStop(.58, new T.Color(ground).getStyle());
  grad.addColorStop(1, new T.Color(ground).getStyle());
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const dir = direction.clone().normalize();
  const sx = ((Math.atan2(dir.z, dir.x) / (2 * Math.PI) + .5) * w + w) % w;
  const sy = Math.acos(dir.y) / Math.PI * h;
  for (const shift of [-w, 0, w]) {
    const glow = ctx.createRadialGradient(sx + shift, sy, 2, sx + shift, sy, 44);
    glow.addColorStop(0, new T.Color(sun).getStyle());
    glow.addColorStop(.24, 'rgba(255,244,216,.75)');
    glow.addColorStop(1, 'rgba(255,244,216,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx + shift - 44, sy - 44, 88, 88);
  }
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// Budget pixel density over a rolling FPS sample without changing physics.
export function adaptiveResolution(renderer, maxRatio, minRatio = .8) {
  let ratio = maxRatio, elapsed = 0, frames = 0;
  renderer.setPixelRatio(ratio);
  return {
    get ratio() { return ratio; },
    sample(dt, active = true) {
      if (!active || dt <= 0 || dt > .5 || document.hidden) {
        elapsed = frames = 0;
        return false;
      }
      elapsed += dt; frames++;
      if (elapsed < 2.5) return false;
      const fps = frames / elapsed;
      elapsed = frames = 0;
      const target = fps < 38 ? Math.max(minRatio, ratio * .88)
        : fps > 57 ? Math.min(maxRatio, ratio + .07) : ratio;
      if (Math.abs(target - ratio) < .035) return false;
      ratio = target;
      renderer.setPixelRatio(ratio);
      return true;
    }
  };
}
