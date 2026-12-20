import { disc, polygon } from "./platformer-scenery.js";

const bursts = {
  jump: [7, 95, 0.28, 28, 0, 0],
  land: [9, 110, 0.32, 34, 0, 0],
  pulse: [4, 110, 0.14, 0, 12, 0],
  impact: [10, 158, 0.34, 90, 20, 1.5],
  "relay-off": [14, 119, 0.44, 82, 29, 0],
  "core-open": [10, 95, 0.3, 0, 23, 0],
  deflect: [3, 78, 0.16, 24, 10, 0],
  volley: [7, 128, 0.25, 0, 19, 0],
  shield: [12, 142, 0.38, 12, 30, 2],
  hurt: [13, 152, 0.4, 106, 29, 3.5],
  ko: [18, 172, 0.56, 125, 45, 4],
  defeat: [18, 172, 0.56, 125, 45, 4],
  crystal: [13, 110, 0.44, 10, 34, 0],
  reward: [20, 146, 0.65, -25, 47, 0],
  miss: [8, 78, 0.35, 0, 29, 0],
  tunnel: [10, 94, 0.46, 48, 30, 0],
  launch: [10, 87, 0.44, 70, 35, 0],
  boss: [20, 137, 0.55, 75, 51, 2],
  victory: [34, 205, 0.85, 76, 85, 4],
};

const cueColors = {
  shield: "#92e8ff", hurt: "#ff9e89", ko: "#ff9e89", defeat: "#ff9e89",
  reward: "#aaffcc", miss: "#ffca96", tunnel: "#ffe0a8", volley: "#ffbd91",
  "relay-off": "#aaffd4", "core-open": "#b9fff1", deflect: "#d8c7ff",
};

export class RunEffects {
  constructor(reduced) {
    this.motion = !reduced;
    this.reset();
  }

  reset() {
    this.clock = 0;
    this.camera = 0;
    this.subject = null;
    this.jolts = 0;
    this.particles = [];
    this.rings = [];
    this.poses = new Map();
    this.impacts = new WeakMap();
  }

  preference(reduced) {
    this.motion = !reduced;
    this.reset();
  }

  cue(kind, run, x, y, target) {
    if (kind === "impact" && target?.relay !== undefined) kind = "relay-off";
    const burst = bursts[kind];
    if (!burst) return;
    this.poses.set(kind, this.clock);
    if (kind === "impact" && target) this.impacts.set(target, this.clock);
    const [count, velocity, life, gravity, radius, jolt] = burst;
    const color = cueColors[kind] ?? run.world.palette[2];
    if (radius) {
      if (this.rings.length >= 12) this.rings.shift();
      this.rings.push({ x, y, color, radius, life: this.motion ? Math.min(life, 0.48) : 0.16, age: 0 });
    }
    if (!this.motion) return;
    this.jolts = Math.min(4, Math.max(this.jolts, jolt));
    if (this.particles.length + count > 96) this.particles.splice(0, this.particles.length + count - 96);
    for (let i = 0; i < count; i++) {
      const angle = kind === "land" ? -Math.PI * Math.random() : i * Math.PI * 2 / count + Math.random() * 0.45;
      const speed = velocity * (0.35 + Math.random() * 0.65);
      this.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, gravity,
        age: 0, life: life * (0.55 + Math.random() * 0.45),
        size: 1 + Math.random() * (kind === "land" ? 4.2 : 2.6), color: i % 4 ? color : "#fff4da",
        dust: kind === "land" || kind === "jump",
      });
    }
  }

  recent(kind, duration) {
    return Math.max(0, 1 - (this.clock - (this.poses.get(kind) ?? -Infinity)) / duration);
  }

  hit(target) {
    return Math.max(0, 1 - (this.clock - (this.impacts.get(target) ?? -Infinity)) / 0.16);
  }

  get animating() {
    return this.rings.length > 0 || this.particles.length > 0 || this.jolts > 0.02;
  }

  update(dt) {
    this.clock += dt;
    this.jolts *= Math.exp(-18 * dt);
    this.particles = this.particles.filter((p) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      return p.age < p.life;
    });
    this.rings = this.rings.filter((ring) => (ring.age += dt) < ring.life);
  }

  follow(run, width, dt) {
    const { world, player } = run;
    const max = Math.max(0, world.width - width);
    const lead = this.motion ? player.dx * Math.min(0.17, width / 2400) : 0;
    const target = Math.max(0, Math.min(max, player.x + lead - width * 0.39));
    if (this.subject !== player || this.viewWidth !== width || !this.motion) this.camera = target;
    else if (run.phase === "route" || run.phase === "boss" || run.phase === "drop")
      this.camera += (target - this.camera) * (1 - Math.exp(-12 * dt));
    this.subject = player;
    this.viewWidth = width;
    return this.camera;
  }

  draw(ctx, camera, width) {
    ctx.save();
    for (const ring of this.rings) {
      if (ring.x + ring.radius < camera || ring.x - ring.radius > camera + width) continue;
      const progress = ring.age / ring.life;
      const radius = this.motion ? ring.radius * (0.23 + progress * 0.77) : ring.radius * 0.72;
      ctx.globalAlpha = (1 - progress) * 0.72;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 1 + (1 - progress) * 1.3;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.particles) {
      if (p.x < camera - 8 || p.x > camera + width + 8) continue;
      const remaining = 1 - p.age / p.life;
      const size = p.size * (p.dust ? 1.45 - remaining * 0.55 : Math.max(0.35, remaining));
      ctx.globalAlpha = remaining * (p.dust ? 0.25 : 0.9);
      if (p.dust) disc(ctx, p.color, p.x, p.y, size);
      else polygon(ctx, p.color, [[p.x - size, p.y], [p.x, p.y - size], [p.x + size, p.y], [p.x, p.y + size]]);
    }
    ctx.restore();
  }
}
