// Stärkster Hausbot: weicht Geschossen aus, hält vor und schießt über Bande.
TankArena.register({
  apiVersion: 1,
  name: "Bandit",
  version: "1.0",
  create: function (ctx) {
    const R = ctx.rules, W = ctx.arena.width, H = ctx.arena.height, walls = ctx.arena.walls;
    const br = R.bulletRadius, tr = R.tankRadius, hitR = tr + br, TAU = Math.PI * 2;
    const solid = walls.map(w => ({l: w.x - br, t: w.y - br, r: w.x + w.w + br, b: w.y + w.h + br}));

    // ---- Wegsuche auf einem 20er-Raster ----
    const S = 20, C = W / S, Z = H / S, pad = tr + 1;
    const open = (x, y) => x >= pad && y >= pad && x <= W - pad && y <= H - pad &&
      !walls.some(w => x > w.x - pad && x < w.x + w.w + pad && y > w.y - pad && y < w.y + w.h + pad);
    const px = i => (i % C + 0.5) * S, py = i => (Math.floor(i / C) + 0.5) * S;
    const free = Array.from({length: C * Z}, (_, i) => open(px(i), py(i)));
    const nearest = p => {
      let k = -1, best = Infinity;
      for (let i = 0; i < free.length; i++) if (free[i]) {
        const d = (px(i) - p.x) ** 2 + (py(i) - p.y) ** 2;
        if (d < best) { best = d; k = i; }
      }
      return k;
    };
    function field(target) {
      const dist = new Int16Array(free.length).fill(-1), q = [nearest(target)];
      dist[q[0]] = 0;
      for (let k = 0; k < q.length; k++) {
        const i = q[k], c = i % C;
        for (const j of [c ? i - 1 : -1, c < C - 1 ? i + 1 : -1, i - C, i + C]) {
          if (j >= 0 && j < free.length && free[j] && dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
        }
      }
      return dist;
    }

    // ---- Geschossbahn: ruft visit(x0, y0, dx, dy, t0, dauer, abpraller) je Teilstück auf ----
    function trace(x, y, vx, vy, bounces, life, visit) {
      let t = 0;
      for (;;) {
        let u = life - t, fx = false, fy = false;
        const test = (v, a, b) => { if (v >= 0 && v < u - 1e-9) { u = v; fx = a; fy = b; } };
        if (vx > 0) test((W - br - x) / vx, true, false); else if (vx < 0) test((br - x) / vx, true, false);
        if (vy > 0) test((H - br - y) / vy, false, true); else if (vy < 0) test((br - y) / vy, false, true);
        for (const s of solid) {
          const ax = vx ? (s.l - x) / vx : (x >= s.l && x <= s.r ? -Infinity : Infinity), bx = vx ? (s.r - x) / vx : Infinity;
          const ay = vy ? (s.t - y) / vy : (y >= s.t && y <= s.b ? -Infinity : Infinity), by = vy ? (s.b - y) / vy : Infinity;
          const nx = Math.min(ax, bx), ny = Math.min(ay, by), n = Math.max(nx, ny);
          if (n < 0 || n > Math.min(Math.max(ax, bx), Math.max(ay, by))) continue;
          test(n, nx >= ny, ny > nx);
        }
        if (visit(x, y, vx, vy, t, u, bounces) === false) return;
        t += u; x += vx * u; y += vy * u;
        if ((!fx && !fy) || bounces === 0 || t >= life) return;
        bounces--;
        if (fx) vx = -vx;
        if (fy) vy = -vy;
        x += vx * 1e-5; y += vy * 1e-5;
      }
    }

    // Kleinster Abstand zu einem bewegten Ziel entlang der Bahn.
    function closest(from, angle, target, lead) {
      const res = {miss: Infinity, time: 0, self: false};
      trace(from.x, from.y, Math.cos(angle) * R.bulletSpeed, Math.sin(angle) * R.bulletSpeed, R.maxBounces, 1.9,
        (x, y, vx, vy, t0, dur, left) => {
          const tvx = target.vx * lead, tvy = target.vy * lead;
          const rx = x - (target.x + tvx * t0), ry = y - (target.y + tvy * t0), wx = vx - tvx, wy = vy - tvy;
          const u = Math.max(0, Math.min(dur, -(rx * wx + ry * wy) / (wx * wx + wy * wy)));
          const m = Math.hypot(rx + wx * u, ry + wy * u);
          if (left < R.maxBounces) {
            const su = Math.max(0, Math.min(dur, -((x - from.x) * vx + (y - from.y) * vy) / (vx * vx + vy * vy)));
            if (su <= u && Math.hypot(x + vx * su - from.x, y + vy * su - from.y) < hitR + 5) { res.self = true; return false; }
          }
          if (m < res.miss) { res.miss = m; res.time = t0 + u; }
          return m >= hitR - 3;
        });
      return res;
    }

    let dist = null, planned = -99, spin = ctx.random() < 0.5 ? 1 : -1, flip = 1.5;
    const dirs = [[0, 0]];
    for (let k = 0; k < 16; k++) dirs.push([Math.cos(k * TAU / 16), Math.sin(k * TAU / 16)]);

    return function decide(s) {
      const a = s.self, b = s.enemy;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, direct = Math.atan2(dy, dx);

      // ---- Zielen: direkte Linie mit Vorhalt, sonst Fächer über Bande ----
      let aim = direct, shot = null, bestScore = Infinity;
      const consider = angle => {
        for (const lead of [0.85, 0.3]) {
          const r = closest(a, angle, b, lead);
          if (r.self || r.miss > hitR - 3) continue;
          const turn = Math.abs(Math.atan2(Math.sin(angle - a.turretAngle), Math.cos(angle - a.turretAngle)));
          const score = r.time + Math.max(0, turn / R.turretSpeed - a.cooldown) * 0.9 + r.miss * 0.012;
          if (score < bestScore) { bestScore = score; aim = angle; shot = r; }
        }
      };
      const tt = d / R.bulletSpeed;
      consider(Math.atan2(dy + b.vy * tt * 0.85, dx + b.vx * tt * 0.85));
      consider(direct);
      const n = 90, offset = (s.tick / 3 % 4) * TAU / n / 4;
      for (let k = 0; k < n; k++) consider(k * TAU / n + offset);
      const now = closest(a, a.turretAngle, b, 0.6);
      const fire = a.cooldown <= 0.1 && !now.self && now.miss < hitR - 2 && now.time < 1.5;

      // ---- Gefahren: Bahnen aller Geschosse vorausberechnen ----
      const paths = [];
      for (const p of s.bullets) {
        trace(p.x, p.y, p.vx, p.vy, p.bouncesLeft, Math.min(p.life, 1.1), (x, y, vx, vy, t0, dur, left) => {
          if (p.owner === "enemy" || left < R.maxBounces) paths.push([x, y, vx, vy, t0, dur]);
        });
      }
      const danger = (mx, my) => {
        const vx = mx * R.tankSpeed, vy = my * R.tankSpeed;
        let cost = 0;
        for (const [x, y, bx, by, t0, dur] of paths) {
          const rx = x - a.x - vx * t0, ry = y - a.y - vy * t0, wx = bx - vx, wy = by - vy;
          const u = Math.max(0, Math.min(dur, -(rx * wx + ry * wy) / (wx * wx + wy * wy)));
          const m = Math.hypot(rx + wx * u, ry + wy * u);
          if (m < hitR + 7) cost += (hitR + 9 - m) * 14 / (0.25 + t0 + u);
        }
        return cost;
      };

      // ---- Position: annähern, bis es eine Schusslinie gibt, dann seitlich pendeln ----
      if (!dist || s.tick - planned >= 9) { dist = field(b); planned = s.tick; }
      if (s.time > flip) { spin = -spin; flip = s.time + 0.6 + ctx.random() * 1.4; }
      const here = dist[nearest(a)];
      const ahead = s.enemy.hp < s.self.hp;
      const want = ahead ? 300 : 210;
      let move = dirs[0], low = Infinity;
      for (const [mx, my] of dirs) {
        const x = a.x + mx * 24, y = a.y + my * 24;
        if (!open(x, y)) continue;
        let cost = danger(mx, my);
        if (shot && shot.time < 1.2) {
          const nd = Math.hypot(b.x - x, b.y - y);
          cost += Math.abs(nd - want) * 0.10 - spin * (mx * -dy + my * dx) / d * 6;
        } else {
          cost += (dist[nearest({x: a.x + mx * 30, y: a.y + my * 30})] - here) * 7;
        }
        if (cost < low) { low = cost; move = [mx, my]; }
      }
      const len = Math.max(1, Math.hypot(move[0], move[1]));
      return {move: {x: move[0] / len, y: move[1] / len}, aim: aim, fire: fire};
    };
  }
});
