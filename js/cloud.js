/*
 * The homepage drawing. Inside the cloud, software (a code window) and AI (a small network) feed
 * each other: a finished line of code goes through the network, and the answer starts the next line.
 * Outside, security (the shields) slides around the cloud to block every red intruder.
 * The cloud's outline is a loop of points on springs, so every touch sends a ripple around it.
 */
(() => {
  const canvas = document.querySelector(".cloud");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;

  const POINTS = 160;
  const STEP = 1 / 120;
  const TAU = Math.PI * 2;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* Distance from the centre to the edge of a cloud, for each angle (unit size). */
  const outline = (() => {
    const puffs = [
      [-0.58, 0.1, 0.38],
      [-0.12, -0.2, 0.52],
      [0.42, -0.02, 0.44],
      [0.68, 0.18, 0.32],
      [0, 0.5, 0.6],
    ];
    const floor = 0.44;
    let r = Array.from({ length: POINTS }, (_, i) => {
      const a = (i / POINTS) * TAU;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      const top = Math.max(
        ...puffs.map(([x, y, size]) => {
          const along = x * cx + y * cy;
          const inside = size * size - (x * x + y * y - along * along);
          return inside > 0 ? along + Math.sqrt(inside) : 0;
        })
      );
      return cy > 0 ? Math.min(top, floor / cy) : top;
    });
    for (let pass = 0; pass < 3; pass++) {
      r = r.map((v, i) => (r[(i + POINTS - 1) % POINTS] + 2 * v + r[(i + 1) % POINTS]) / 4);
    }
    return r;
  })();

  const bend = new Float32Array(POINTS);
  const speed = new Float32Array(POINTS);
  const agentHeat = new Float32Array(POINTS); /* where an agent just touched the wall */
  const attackHeat = new Float32Array(POINTS); /* where an intruder just hit it */
  const pointer = { x: 0, y: 0, on: false };

  let width = 0;
  let height = 0;
  let scale = 0; /* size of the cloud in px */
  let pace = 1; /* a bigger cloud needs faster, bigger dots to feel the same */
  let drop = 0; /* the outline is taller above its centre than below, so draw it lower */
  let clock = 0;
  let colors = {};

  const wall = (i) => outline[i] * scale + bend[i] + Math.sin(clock * 0.9 + i * 0.12) * scale * 0.008;
  const indexAt = (x, y) => Math.round(((Math.atan2(y, x) + TAU) % TAU) / TAU * POINTS) % POINTS;

  const push = (index, force, heat, gain) => {
    for (let k = -9; k <= 9; k++) {
      const i = (index + k + POINTS) % POINTS;
      const near = Math.exp(-(k * k) / 18);
      speed[i] += force * near;
      heat[i] = Math.min(1, heat[i] + Math.abs(force) * near * gain);
    }
  };

  /* ---------- software: a window that writes code (sizes are fractions of the cloud) ---------- */

  const ROWS = 5;
  const code = { x: -0.43, y: 0.05, w: 0.64, h: 0.48, lines: [], waiting: 2, scroll: 0 };

  const newLine = () => {
    const indent = [0, 0.09, 0.09, 0.18][Math.floor(Math.random() * 4)];
    const tokens = [];
    let end = indent;
    for (let n = 0; n < 3; n++) {
      const size = 0.09 + Math.random() * 0.2;
      if (end + size > 0.92) break;
      tokens.push({ from: end, size, tone: n === 0 ? "accent" : Math.random() < 0.3 ? "accent" : "soft" });
      end += size + 0.045;
    }
    return { tokens, typed: indent, end: end - 0.045 };
  };

  for (let i = 0; i < ROWS - 1; i++) {
    const line = newLine();
    line.typed = line.end;
    code.lines.push(line);
  }

  /* ---------- AI: a network whose first point is the plug on the window ---------- */

  const HOP = 0.24; /* seconds for a signal to cross one layer */
  const layers = [[-0.11, 1], [0.17, 3], [0.43, 4], [0.69, 3]].map(([x, count]) =>
    Array.from({ length: count }, (_, i) => ({ x, y: 0.05 + (i - (count - 1) / 2) * 0.155, heat: 0 }))
  );
  const ROUTE = [0, 1, 2, 3, 2, 1, 0]; /* there and back */
  const signals = [];

  const pick = (layer, count) => [...layer].sort(() => Math.random() - 0.5).slice(0, count);
  const send = () => {
    const stops = [layers[0], pick(layers[1], 2), pick(layers[2], 2), pick(layers[3], 1)];
    signals.push({ stops: ROUTE.map((n) => stops[n]), hop: 0, along: 0 });
  };

  const think = (dt) => {
    for (const node of layers.flat()) node.heat *= 1 - 2.4 * dt;

    let line = code.lines.at(-1);
    if (line.typed >= line.end && code.waiting > 0) {
      code.waiting--;
      line = newLine();
      code.lines.push(line);
      if (code.lines.length > ROWS) code.scroll += 1;
      if (code.lines.length > ROWS + 3) code.lines.shift();
    }
    if (line.typed < line.end) {
      line.typed = Math.min(line.end, line.typed + 0.75 * dt);
      if (line.typed >= line.end) send();
    }
    code.scroll *= 1 - 9 * dt;

    for (const signal of signals) {
      signal.along += dt / HOP;
      if (signal.along < 1) continue;
      signal.along = 0;
      signal.hop++;
      for (const node of signal.stops[signal.hop]) node.heat = 1;
      if (signal.hop === ROUTE.length - 1) code.waiting++;
    }
    if (signals[0]?.hop === ROUTE.length - 1) signals.shift();
  };

  /* Agents keep clear of these two, so nothing runs across them. */
  const furniture = [
    { x: code.x, y: code.y, rx: 0.42, ry: 0.36 },
    { x: 0.43, y: 0.05, rx: 0.4, ry: 0.38 },
  ];

  /* ---------- security: shields that slide around the outside ---------- */

  const shields = [0.62, 0.95, 0.28].map((at) => ({ at: at * POINTS, home: at * POINTS, speed: 0, kick: 0, kickSpeed: 0 }));
  const sparks = [];
  let shieldSize = 0;

  const around = (from, to) => ((to - from + POINTS * 1.5) % POINTS) - POINTS / 2;

  /* A spot just outside the wall. `at` can fall between two points. */
  const outside = (at, gap) => {
    const i = Math.floor(at);
    const [ax, ay] = point(i);
    const [bx, by] = point(i + 1);
    const [px, py] = point(i - 4);
    const [qx, qy] = point(i + 5);
    const size = Math.hypot(qx - px, qy - py) || 1;
    return [ax + (bx - ax) * (at - i) + ((qy - py) / size) * gap, ay + (by - ay) * (at - i) - ((qx - px) / size) * gap];
  };

  /* Follow an intruder's path to find where, and how soon, it will reach the wall. */
  const foresee = (one) => {
    for (let t = 0; t < 8; t += 0.05) {
      const x = one.x + one.vx * t;
      const y = one.y + one.vy * t;
      for (let i = 0; i < POINTS; i++) {
        const [wx, wy] = point(i);
        if (Math.hypot(wx - x, wy - y) < shieldSize * 1.6) return { at: i, when: clock + t };
      }
    }
    return null;
  };

  const guard = (dt) => {
    const free = new Set(shields);
    const threats = intruders.filter((one) => one.wait <= 0 && one.target && !one.blocked);
    threats.sort((a, b) => a.target.when - b.target.when);
    for (const one of threats) {
      const nearest = [...free].sort((a, b) => Math.abs(around(a.at, one.target.at)) - Math.abs(around(b.at, one.target.at)))[0];
      if (!nearest) break;
      free.delete(nearest);
      nearest.goal = one.target.at;
    }
    for (const shield of shields) {
      if (free.has(shield)) shield.goal = shield.home + Math.sin(clock * 0.35 + shield.home) * 9;
      let pull = around(shield.at, shield.goal) * 22;
      for (const other of shields) {
        const gap = around(other.at, shield.at);
        if (other !== shield && free.has(shield) && Math.abs(gap) < 14) pull += Math.sign(gap || 1) * (14 - Math.abs(gap)) * 40;
      }
      shield.speed += (Math.max(-420, Math.min(420, pull)) - shield.speed * 8) * dt;
      shield.at = (shield.at + shield.speed * dt + POINTS) % POINTS;
      shield.kickSpeed += (-160 * shield.kick - 14 * shield.kickSpeed) * dt;
      shield.kick += shield.kickSpeed * dt;
      [shield.x, shield.y] = outside(shield.at, shieldSize * 1.25 + shield.kick);

      for (const one of intruders) {
        if (one.wait > 0 || one.blocked) continue;
        const [dx, dy] = [one.x - shield.x, one.y - shield.y];
        const gap = Math.hypot(dx, dy) || 1;
        if (gap > shieldSize + 5) continue;
        /* Bounce it away from the wall, dent the cloud behind the shield, and light the hit in red. */
        const [wx, wy] = outside(shield.at, 0);
        const lift = Math.hypot(shield.x - wx, shield.y - wy) || 1;
        const aim = Math.atan2(dy / gap + (shield.y - wy) / lift, dx / gap + (shield.x - wx) / lift);
        const into = one.vx * Math.cos(aim) + one.vy * Math.sin(aim);
        const back = Math.max(0, 70 * pace + Math.abs(into) * 0.4 - into);
        one.vx += Math.cos(aim) * back;
        one.vy += Math.sin(aim) * back;
        one.blocked = true;
        shield.kickSpeed -= 130 * pace;
        push(Math.round(shield.at) % POINTS, -85 * pace, attackHeat, 0.02);
        sparks.push({ x: shield.x + (dx / gap) * shieldSize, y: shield.y + (dy / gap) * shieldSize, age: 0 });
      }
    }
    for (const spark of sparks) spark.age += dt / 0.7;
    if (sparks[0]?.age >= 1) sparks.shift();
  };

  /* ---------- agents and intruders ---------- */

  const starts = [[-0.34, -0.42], [0.02, -0.4], [0.3, -0.36], [0, 0.36]];
  const agents = starts.map(([x, y], i) => ({ x, y, heading: i * 2.5, vx: 0, vy: 0, trail: [], cruise: 44 + i * 7 }));

  const intruders = Array.from({ length: 3 }, (_, i) => ({ wait: 0.6 + i * 1.7, trail: [], life: 0 }));

  const launch = (one) => {
    /* Come in from the edges that have the most empty space in front of them. */
    const beside = Math.max(0, width / 2 - scale);
    const above = Math.max(0, height / 2 - scale * 0.6);
    const sign = Math.random() < 0.5 ? -1 : 1;
    if (Math.random() * (beside ** 2 + above ** 2) < beside ** 2) {
      one.x = sign * (width / 2 + 8);
      one.y = (Math.random() - 0.5) * height - drop;
    } else {
      one.x = (Math.random() - 0.5) * width;
      one.y = sign * (height / 2 + 8) - drop;
    }
    const aim = Math.atan2(-one.y + (Math.random() - 0.5) * scale * 0.7, -one.x + (Math.random() - 0.5) * scale * 0.9);
    one.vx = Math.cos(aim) * 95 * pace;
    one.vy = Math.sin(aim) * 95 * pace;
    one.life = 0;
    one.trail = [];
    one.blocked = false;
    one.target = foresee(one);
  };

  const remember = (one, length) => {
    one.trail.push(one.x, one.y);
    if (one.trail.length > length * 2) one.trail.splice(0, 2);
  };

  const step = (dt) => {
    clock += dt;

    for (let i = 0; i < POINTS; i++) {
      const sides = bend[(i + POINTS - 1) % POINTS] + bend[(i + 1) % POINTS] - 2 * bend[i];
      speed[i] += (-55 * bend[i] + 1500 * sides - 3.2 * speed[i]) * dt;
      agentHeat[i] *= 1 - 1.6 * dt;
      attackHeat[i] *= 1 - 1.2 * dt;
    }
    for (let i = 0; i < POINTS; i++) bend[i] += speed[i] * dt;

    if (pointer.on) {
      for (let i = 0; i < POINTS; i++) {
        const a = (i / POINTS) * TAU;
        const r = wall(i);
        const gap = Math.hypot(Math.cos(a) * r - pointer.x, Math.sin(a) * r - pointer.y);
        if (gap < 70) speed[i] += Math.sign(r - Math.hypot(pointer.x, pointer.y)) * (1 - gap / 70) * 1100 * dt;
      }
    }

    think(dt);
    guard(dt);

    for (const one of agents) {
      one.heading += (Math.sin(clock * 0.7 + one.cruise) + Math.sin(clock * 1.3 + one.cruise * 2)) * 1.1 * dt;
      let ax = Math.cos(one.heading) * one.cruise * pace - one.vx;
      let ay = Math.sin(one.heading) * one.cruise * pace - one.vy;
      const r = Math.hypot(one.x, one.y) || 1;
      const i = indexAt(one.x, one.y);
      const room = wall(i) - r;
      if (room < 22) {
        const press = (22 - room) / 22;
        ax -= (one.x / r) * press * 420;
        ay -= (one.y / r) * press * 420;
        push(i, press * 130 * dt, agentHeat, 0.02);
        /* Turn the heading back towards the middle. */
        const turn = Math.atan2(-one.y, -one.x) - one.heading;
        one.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * 3.2 * press * dt;
      }
      for (const item of furniture) {
        const [dx, dy] = [one.x / scale - item.x, one.y / scale - item.y];
        const inside = 1 - Math.hypot(dx / item.rx, dy / item.ry);
        if (inside <= 0) continue;
        const away = Math.atan2(dy, dx);
        ax += Math.cos(away) * inside * 420 * pace;
        ay += Math.sin(away) * inside * 420 * pace;
        const turn = away - one.heading;
        one.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * 4 * inside * dt;
      }
      if (pointer.on) {
        const [dx, dy] = [pointer.x - one.x, pointer.y - one.y];
        const gap = Math.hypot(dx, dy) || 1;
        if (gap > 30 && gap < scale) {
          ax += (dx / gap) * 45;
          ay += (dy / gap) * 45;
        }
      }
      one.vx += ax * 2.6 * dt;
      one.vy += ay * 2.6 * dt;
      one.x += one.vx * dt;
      one.y += one.vy * dt;
    }

    for (const one of intruders) {
      if (one.wait > 0) {
        one.wait -= dt;
        if (one.wait <= 0) launch(one);
        continue;
      }
      one.life += dt;
      const r = Math.hypot(one.x, one.y) || 1;
      const i = indexAt(one.x, one.y);
      const room = r - wall(i);
      if (room < 16) {
        const press = Math.min(1.6, (16 - room) / 16);
        one.vx += (one.x / r) * press * 1500 * dt;
        one.vy += (one.y / r) * press * 1500 * dt;
        push(i, -press * 420 * dt, attackHeat, 0.12);
      }
      one.x += one.vx * dt;
      one.y += one.vy * dt;
      if (Math.abs(one.x) > width / 2 + 30 || Math.abs(one.y + drop) > height / 2 + 30 || one.life > 14) {
        one.wait = 1.2 + Math.random() * 2.2;
        one.trail = [];
      }
    }
  };

  const point = (i) => {
    const a = (i / POINTS) * TAU;
    const r = wall((i + POINTS) % POINTS);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };

  const mover = (one, color, size) => {
    const { trail } = one;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineCap = "round";
    for (let i = 2; i < trail.length; i += 2) {
      const age = i / trail.length;
      ctx.globalAlpha = age * age * 0.55;
      ctx.lineWidth = size * 1.5 * age;
      ctx.beginPath();
      ctx.moveTo(trail[i - 2], trail[i - 1]);
      ctx.lineTo(trail[i], trail[i + 1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(one.x, one.y, size, 0, TAU);
    ctx.fill();
  };

  const glow = (heat, color, size) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = "round";
    for (let i = 0; i < POINTS; i++) {
      if (heat[i] < 0.03) continue;
      ctx.globalAlpha = heat[i];
      ctx.beginPath();
      ctx.moveTo(...point(i));
      ctx.lineTo(...point(i + 1));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  const disc = (x, y, size) => {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
  };

  const box = (x, y, w, h, corner) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, corner);
  };

  const drawCode = () => {
    const w = code.w * scale;
    const h = code.h * scale;
    const bar = h * 0.17;
    const edge = Math.max(1.5, scale * 0.0075);
    ctx.save();
    ctx.translate(code.x * scale - w / 2, code.y * scale - h / 2);
    box(0, 0, w, h, scale * 0.035);
    ctx.fillStyle = colors.bg;
    ctx.fill();
    ctx.save();
    ctx.clip();

    const pad = w * 0.08;
    const row = (h - bar - pad * 0.9) / ROWS;
    const thick = row * 0.42;
    const first = Math.max(0, code.lines.length - ROWS);
    ctx.beginPath();
    ctx.rect(0, bar, w, h - bar);
    ctx.clip();
    code.lines.forEach((line, i) => {
      const y = bar + pad * 0.45 + (i - first + code.scroll + 0.5) * row;
      const wide = w - pad * 2;
      for (const { from, size, tone } of line.tokens) {
        const shown = Math.min(size, line.typed - from);
        if (shown <= 0) continue;
        ctx.fillStyle = colors[tone];
        box(pad + from * wide, y - thick / 2, shown * wide, thick, thick / 2);
        ctx.fill();
      }
      if (i === code.lines.length - 1 && (line.typed < line.end || clock % 1 < 0.6)) {
        ctx.fillStyle = colors.ink;
        ctx.fillRect(pad + (line.typed + 0.025) * wide, y - thick * 0.9, Math.max(1.5, thick * 0.4), thick * 1.8);
      }
    });
    ctx.restore();

    ctx.fillStyle = ctx.strokeStyle = colors.ink;
    ctx.lineWidth = edge;
    ctx.beginPath();
    ctx.moveTo(0, bar);
    ctx.lineTo(w, bar);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      disc(pad + i * bar * 0.55, bar / 2, bar * 0.15);
      ctx.fill();
    }
    box(0, 0, w, h, scale * 0.035);
    ctx.stroke();
    ctx.restore();
  };

  const drawNetwork = () => {
    const line = (a, b) => {
      ctx.beginPath();
      ctx.moveTo(a.x * scale, a.y * scale);
      ctx.lineTo(b.x * scale, b.y * scale);
      ctx.stroke();
    };
    const edge = Math.max(1, scale * 0.0045);
    ctx.strokeStyle = colors.soft;
    ctx.lineWidth = edge;
    ctx.globalAlpha = 0.4;
    for (let n = 1; n < layers.length; n++) {
      for (const a of layers[n - 1]) for (const b of layers[n]) line(a, b);
    }

    ctx.strokeStyle = ctx.fillStyle = colors.accent;
    ctx.lineWidth = edge * 2.2;
    for (const { stops, hop, along } of signals) {
      if (!stops[hop + 1]) continue;
      for (const a of stops[hop]) {
        for (const b of stops[hop + 1]) {
          ctx.globalAlpha = Math.sin(along * Math.PI);
          line(a, b);
          ctx.globalAlpha = 1;
          disc((a.x + (b.x - a.x) * along) * scale, (a.y + (b.y - a.y) * along) * scale, scale * 0.013);
          ctx.fill();
        }
      }
    }

    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = Math.max(1.5, scale * 0.0075);
    layers.forEach((layer, n) => {
      for (const { x, y, heat } of layer) {
        disc(x * scale, y * scale, scale * (n ? 0.036 + heat * 0.007 : 0.02));
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.bg;
        ctx.fill();
        ctx.globalAlpha = heat;
        ctx.fillStyle = colors.accent;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
      }
    });
  };

  const drawShield = ({ x, y }) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(shieldSize, shieldSize);
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.bezierCurveTo(0.25, -0.8, 0.55, -0.7, 0.84, -0.7);
    ctx.bezierCurveTo(0.9, 0.1, 0.65, 0.75, 0, 1.05);
    ctx.bezierCurveTo(-0.65, 0.75, -0.9, 0.1, -0.84, -0.7);
    ctx.bezierCurveTo(-0.55, -0.7, -0.25, -0.8, 0, -1);
    ctx.closePath();
    ctx.fillStyle = colors.accent;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.36, 0);
    ctx.lineTo(-0.08, 0.28);
    ctx.lineTo(0.38, -0.26);
    ctx.strokeStyle = colors.bg;
    ctx.lineWidth = 0.2;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  };

  const drawSpark = ({ x, y, age }) => {
    const out = 1 - (1 - age) ** 3;
    ctx.strokeStyle = colors.warm;
    ctx.globalAlpha = 1 - age;
    ctx.lineWidth = 3.5 * (1 - age) + 0.5;
    disc(x, y, shieldSize * (0.25 + out * 1.1));
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2 + drop);

    ctx.beginPath();
    for (let i = 0; i <= POINTS; i++) {
      const [x, y] = point(i);
      const [nx, ny] = point(i + 1);
      if (i === 0) ctx.moveTo((x + nx) / 2, (y + ny) / 2);
      else ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.closePath();
    ctx.fillStyle = colors.fill;
    ctx.fill();
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    /* Light up the wall where it was touched: green from inside, red from outside. */
    glow(agentHeat, colors.accent, 5);
    glow(attackHeat, colors.warm, 7);

    for (const one of agents) mover(one, colors.accent, 4.5 * pace);
    drawNetwork();
    drawCode();
    shields.forEach(drawShield);
    sparks.forEach(drawSpark);
    for (const one of intruders) if (one.wait <= 0) mover(one, colors.warm, 5 * pace);
    ctx.restore();
  };

  /* ---------- running it ---------- */

  let frame = 0;
  let last = 0;
  let spare = 0;
  let visible = true;

  const tick = (now) => {
    spare += Math.min(0.05, (now - last) / 1000);
    last = now;
    while (spare >= STEP) {
      step(STEP);
      spare -= STEP;
    }
    for (const one of agents) remember(one, 34);
    for (const one of intruders) if (one.wait <= 0) remember(one, 22);
    draw();
    frame = requestAnimationFrame(tick);
  };

  const play = () => {
    cancelAnimationFrame(frame);
    if (calm.matches) {
      draw();
    } else if (visible) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  const readColors = () => {
    const css = getComputedStyle(document.documentElement);
    const get = (name) => css.getPropertyValue(name).trim();
    colors = { ink: get("--ink"), soft: get("--soft"), bg: get("--bg"), fill: get("--lift"), accent: get("--accent"), warm: get("--warm") };
  };

  const resize = () => {
    const before = scale;
    const ratio = Math.min(2, devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    scale = Math.min(width * 0.41, height * 0.68); /* leaves a margin for the shields */
    shieldSize = Math.max(11, scale * 0.066);
    pace = Math.max(0.9, Math.min(1.45, scale / 210));
    drop = scale * 0.14;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    /* Agents start in unit coordinates, then keep their place when the size changes. */
    const grow = before ? scale / before : scale;
    for (const one of agents) {
      one.x *= grow;
      one.y *= grow;
      one.trail = [];
    }
    for (const shield of shields) [shield.x, shield.y] = outside(shield.at, shieldSize * 1.25);
    draw();
  };

  canvas.addEventListener("pointermove", (e) => {
    const box = canvas.getBoundingClientRect();
    pointer.x = e.clientX - box.left - width / 2;
    pointer.y = e.clientY - box.top - height / 2 - drop;
    pointer.on = true;
  });
  for (const type of ["pointerleave", "pointercancel"]) {
    canvas.addEventListener(type, () => (pointer.on = false));
  }

  readColors();
  resize();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    play();
  }).observe(canvas);
  calm.addEventListener("change", play);
  addEventListener("themechange", () => {
    readColors();
    draw();
  });
})();
