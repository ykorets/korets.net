// Project a shallow 3D scene onto a transparent canvas. Text stays in the DOM.
export function createEngine(surface, texture, anchors, light) {
  const ctx = surface.getContext('2d'),
    T = texture.getContext('2d'),
    tau = 2 * Math.PI,
    sn = Math.sin,
    cs = Math.cos;
  // Cache the normals of a unit sphere. Its reflection runs at a lower rate than the paths.
  const size = (texture.width = texture.height = light ? 104 : 168),
    h = size / 2;
  if (!ctx || !T) return null;
  const img = T.createImageData(size, size),
    c = img.data,
    verts = [];
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5 - h) / h,
        y = (j + 0.5 - h) / h,
        r = x * x + y * y;
      if (r > 1) continue;
      const z = Math.sqrt(1 - r),
        p = (j * size + i) * 4;
      c[p + 3] = Math.min(255, 255 * z * h);
      verts.push(p, x, y, z, Math.pow(1 - z, 2), Math.pow(r, 2));
    }
  const v = new Float32Array(verts);
  function sphere(t, ax, ay, heat) {
    const a = 0.36 * t + ax * 0.72,
      co = cs(a),
      si = sn(a),
      k1 = 0.5 + 0.19 * ay,
      k2 = 0.48 + ax * 0.15;
    const lx = -0.38 + 0.23 * cs(a) + ax * 0.33,
      ly = -0.78 + 0.12 * sn(a) + ay * 0.24;
    for (let i = 0; i < v.length; i += 6) {
      const p = v[i],
        x = v[i + 1],
        y = v[i + 2],
        z = v[i + 3],
        rim = v[i + 4],
        r = v[i + 5];
      const u = co * x + si * y,
        w = -si * x + co * y;
      const l = u * 0.68 + w * 0.22 + z * 0.44,
        g = w * (0.6 + z) + 0.3 * sn(4 * u - t * 0.72) - k1 * z;
      const film = sn(9 * l + 3 * sn(2.5 * g + t * 0.6) + t * 0.75);
      const band = g + 0.16 * film + 0.1 * ax;
      const caustic =
        (0.06 / (0.06 + band * band * 16) + 0.018 / (0.018 + (band - 0.16) * (band - 0.16) * 18)) * r;
      const spark = (x - lx) * (x - lx) + (y - ly) * (y - ly) * 1.5;
      const glow = (0.023 / (0.023 + spark)) * (0.7 + r * 0.8);
      const spec =
        r *
        (0.07 / (0.07 + Math.pow(z - 0.27 - 0.1 * sn(3 * u + t), 2) * 38)) *
        (0.57 - 0.41 * sn(w * 6 - 0.4 * t));
      const light =
        0.24 - 0.22 * y - 0.08 * x + 0.2 * heat + 0.16 * film * r + 0.14 * sn(g * 4 + t) * z + 0.1 * k2;
      const white = glow * 1.42 + rim * 0.96 + spec * 0.88 + caustic * 0.6;
      c[p] = 40 + light * 85 + white * 185 + 24 * r + u * r * 28;
      c[p + 1] = 19 + light * 85 + white * 158 + 16 * r - w * r * 28;
      c[p + 2] = 135 + light * 162 + white * 125 + 54 * r;
    }
    T.putImageData(img, 0, 0);
  }
  function dot(x, y, r, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  function glow(x, y, r, col, alpha = 1) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(0.36, col + '63');
    g.addColorStop(1, col + '00');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function line(points, color, width = 1, alpha = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.stroke();
  }
  function cubic(a, b, c, d, t) {
    let s = 1 - t;
    return [0, 1].map(
      (k) => a[k] * s * s * s + 3 * b[k] * s * s * t + 3 * c[k] * s * t * t + d[k] * t * t * t,
    );
  }
  let lastTexture = -1;
  return function render(t, ax = 0, ay = 0, chosen = -1, zoom = 1) {
    const beat = t / 1.55,
      frac = beat % 1,
      from = Math.floor(beat) % anchors.length,
      to = (from + 1) % anchors.length;
    const hx = 280 + ax * 9,
      hy = 260 + ay * 8,
      hub = [hx, hy];
    const heat = Math.exp(-Math.pow((frac - 0.49) * 7, 2));
    const rr = (68 + 2.5 * heat) * zoom;
    const nodes = anchors.map(([x, y], k) => {
      const power =
        chosen >= 0 ? Number(chosen === k) : from === k ? (1 - frac) ** 2 : to === k ? frac ** 2 : 0;
      const depth = ((x - 280) / 560) * ax + ((y - 260) / 520) * ay;
      const dx = ax * (5 + 3 * depth),
        dy = ay * 5 + sn(t * 1.2 + k * 1.43) * 2.5;
      return { x: x + dx, y: y + dy, dx, dy, scale: 1 + depth * 0.036 + power * 0.027, power };
    });
    ctx.setTransform(surface.width / 560, 0, 0, surface.height / 520, 0, 0);
    ctx.clearRect(0, 0, 560, 520);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    glow(hx, hy, 222 * zoom, '#5B2DCB', 0.39 + heat * 0.12);
    glow(hx, hy, 145 * zoom, '#8652FF', 0.43 + heat * 0.18);
    for (const [k, n] of nodes.entries()) {
      const mid = (n.x + hx) / 2;
      const active = chosen >= 0 ? chosen === k : k === from || k === to;
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.bezierCurveTo(mid, n.y, mid, hy, hx, hy);
      ctx.strokeStyle = '#ac91ff';
      ctx.lineWidth = 1.35;
      ctx.globalAlpha = active ? 0.65 : 0.29;
      ctx.stroke();
      if (!active) continue;
      const loc = chosen >= 0 ? 0.5 + 0.39 * sn(t * 3) : k === from ? frac * 1.55 : (1 - frac) * 1.55;
      if (loc > 1) continue;
      const point = (u) => cubic([n.x, n.y], [mid, n.y], [mid, hy], hub, u);
      const dir = chosen >= 0 ? Math.sign(cs(t * 3)) : k === from ? 1 : -1;
      for (let b = 12; b > 0; b--) {
        const u = loc - dir * b * 0.016;
        if (u < 0 || u > 1) continue;
        const segment = [point(u), point(u + dir * 0.016)];
        line(segment, '#AD8FFF', 6, (13 - b) * 0.014);
        line(segment, '#DAC6FF', 2.4, (13 - b) * 0.07);
      }
      const [x, y] = point(loc);
      glow(x, y, 21, '#A781FF', 0.85);
      dot(x, y, 3.3, '#F9F7FF');
    }
    // Draw a half orbit behind the sphere and the other in front. Batch the
    // segments into two strokes per orbit, rather than hundreds per frame.
    function drawPass(front) {
      const steps = light ? 20 : 44;
      for (let a = 0; a < (light ? 2 : 3); a++) {
        const radius = 91 + a * 13;
        const theta = [-0.38, 0.59, 1.67][a] + sn(t * 0.43 + a) * 0.28 + ax * 0.41;
        const tilt = Math.min(1.09, [0.96, 0.88, 0.59][a] + 0.19 * cs(t * 0.53 + a) + ay * 0.32);
        const sinT = sn(theta),
          cosT = cs(theta),
          sinL = sn(tilt),
          cosL = cs(tilt);
        function project(u, r = radius) {
          const x = r * cs(u),
            y = r * sn(u) * cosL,
            z = r * sn(u) * sinL,
            f = 565 / (565 - z);
          return [hx + (x * cosT - y * sinT) * f, hy + (y * cosT + x * sinT) * f];
        }
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = (front ? 0 : Math.PI) + (Math.PI * i) / steps;
          const [x, y] = project(u);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.globalAlpha = (front ? 0.42 : 0.21) * (a === 2 ? 0.62 : 1);
        ctx.strokeStyle = '#D5C3FF';
        ctx.lineWidth = 0.95;
        ctx.stroke();
        const phase = t * [1.09, -0.82, 0.58][a] + 2 * a;
        if (!light)
          for (let i = 0; i < 44; i++) {
            const u = (tau * i) / 44 + phase * 0.23;
            if (sn(u) > 0 !== front) continue;
            const [x, y] = project(u, radius + 4 + 13 * sn(i * 38.54 + a * 3.719));
            dot(x, y, 0.72, '#CEB7FF', 0.38 + 0.18 * sn(i * 66 + t + a));
          }
        if (sn(phase) > 0 === front) {
          const [x, y] = project(phase);
          glow(x, y, 15, '#B896FF', 0.94);
          dot(x, y, a === 0 ? 2.8 : 1.85, '#FFF7FF');
        }
      }
    }
    drawPass(false);
    if (t - lastTexture >= (light ? 0.065 : 0.039)) {
      sphere(t, ax, ay, heat);
      lastTexture = t;
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(texture, hx - rr, hy - rr, rr * 2, rr * 2);
    ctx.beginPath();
    ctx.arc(hx, hy, rr, 0, tau);
    ctx.strokeStyle = '#D8C9FF';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.61;
    ctx.stroke();
    drawPass(true);
    ctx.globalAlpha = 1;
    return { nodes, hub, progress: (beat % anchors.length) / anchors.length };
  };
}

// The static wires remain available if canvas is disabled or frames are expensive.
export function mountEngine(root, reduced) {
  if (reduced.matches) return;
  const canvas = root.querySelector('canvas'),
    hub = root.querySelector('.hub'),
    toggle = root.querySelector('.toggle'),
    track = root.querySelector('.track div');
  const cards = Array.from(root.querySelectorAll('.department'));
  const anchors = cards.map((el) => [Number(el.dataset.x), Number(el.dataset.y)]);
  const light =
    matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4 || root.clientWidth < 471;
  const draw = createEngine(canvas, document.createElement('canvas'), anchors, light);
  if (!draw) return;

  let width = 0,
    visible = false,
    paused = false,
    frame = 0,
    last = 0,
    time = 0.24;
  let fps = light ? 30 : 60,
    misses = 0,
    previous = 0,
    ax = 0,
    ay = 0,
    tx = 0,
    ty = 0,
    selected = -1,
    until = 0;
  function paint() {
    const k = width / 560;
    const {
      nodes,
      hub: [hx, hy],
      progress,
    } = draw(time, ax, ay, time < until ? selected : -1, width <= 470 ? 1.2 : 1);
    hub.style.transform = `translate(-50%,-50%) translate(${(hx - 280) * k}px,${(hy - 260) * k}px)`;
    for (const [i, n] of nodes.entries()) {
      const style = cards[i].style;
      style.setProperty('--dx', n.dx * k + 'px');
      style.setProperty('--dy', n.dy * k + 'px');
      style.setProperty('--scale', n.scale.toFixed(3));
      style.setProperty('--power', n.power.toFixed(2));
    }
    const fill = progress < 0.88 ? progress / 0.88 : (1 + Math.cos((Math.PI * (progress - 0.88)) / 0.12)) / 2;
    track.style.setProperty('--progress', String(0.1 + 0.9 * fill));
  }
  function tick(now) {
    const elapsed = now - last;
    if (last && elapsed < 1000 / fps - 1) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const dt = last ? Math.min(0.05, elapsed / 1000) : 0;
    last = now;
    time += dt;
    const easing = 1 - Math.exp(-dt * 6);
    ax += (tx - ax) * easing;
    ay += (ty - ay) * easing;
    const start = performance.now();
    paint();
    // Allow occasional long frames. Sustained load halves the cap, then
    // returns to the accessible static diagram instead of competing with scroll.
    const slow = performance.now() - start > 500 / fps || (previous && now - previous > 1800 / fps);
    previous = now;
    misses = slow ? misses + 1 : Math.max(0, misses - 1);
    if (misses >= 8) {
      if (fps === 30) {
        stop();
        return;
      }
      fps = 30;
      misses = 0;
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = last = previous = 0;
    if (visible && width && !paused && !document.hidden && !reduced.matches)
      frame = requestAnimationFrame(tick);
  }
  function size() {
    width = root.clientWidth;
    if (width) {
      canvas.width = Math.round(width * Math.min(devicePixelRatio || 1, light ? 1.25 : 2));
      canvas.height = Math.round((canvas.width * 520) / 560);
      if (visible || paused) paint();
    }
    sync();
  }
  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  const resize = new ResizeObserver(size);
  const events = new AbortController(),
    options = { signal: events.signal };
  function stop() {
    cancelAnimationFrame(frame);
    view.disconnect();
    resize.disconnect();
    events.abort();
    root.classList.remove('running');
    hub.style.removeProperty('transform');
    for (const el of cards) {
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
      for (const key of ['--dx', '--dy', '--scale', '--power']) el.style.removeProperty(key);
    }
    track.style.removeProperty('--progress');
    canvas.width = canvas.height = 0;
  }
  function reset() {
    tx = ty = 0;
    until = 0;
  }
  root.addEventListener(
    'pointermove',
    (e) => {
      if (paused || e.pointerType === 'touch') return;
      const rect = root.getBoundingClientRect();
      tx = ((e.clientX - rect.left) * 2) / rect.width - 1;
      ty = ((e.clientY - rect.top) * 2) / rect.height - 1;
    },
    options,
  );
  root.addEventListener(
    'pointerleave',
    (e) => {
      if (e.pointerType !== 'touch') reset();
    },
    options,
  );
  root.addEventListener('pointercancel', reset, options);
  cards.forEach((card, i) => {
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    function highlight() {
      selected = i;
      until = Infinity;
    }
    function clear() {
      if (selected === i) until = 0;
    }
    card.addEventListener(
      'focus',
      (e) => {
        if (e.target.matches(':focus-visible')) highlight();
      },
      options,
    );
    card.addEventListener('blur', clear, options);
    card.addEventListener(
      'pointerenter',
      (e) => {
        if (e.pointerType !== 'touch') highlight();
      },
      options,
    );
    card.addEventListener(
      'pointerleave',
      (e) => {
        if (e.pointerType !== 'touch') clear();
      },
      options,
    );
    card.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          card.click();
        }
      },
      options,
    );
    card.addEventListener(
      'click',
      () => {
        selected = i;
        until = time + 2.5;
        if (paused) paint();
      },
      options,
    );
  });
  toggle.addEventListener(
    'click',
    () => {
      paused = !paused;
      toggle.setAttribute('aria-pressed', String(paused));
      sync();
    },
    options,
  );
  reduced.addEventListener('change', stop, options);
  document.addEventListener('visibilitychange', sync, options);
  size();
  if (width) paint();
  root.classList.add('running');
  resize.observe(root);
  view.observe(root);
}
