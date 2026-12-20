import { FLIGHT_HEIGHT } from "./starfighter-art.js";

export const SECTORS = [
  { name: "Outer Beacon", limit: 11, squads: [["scout", 3, 72, 0.25], ["scout", 2, 122, 2.6]] },
  { name: "Comet Crossing", limit: 12, squads: [["raider", 3, 82, 0.25], ["scout", 3, 140, 2.4]] },
  { name: "Ember Relay", limit: 13, squads: [["gunship", 2, 64, 0.3], ["raider", 4, 122, 2.2]] },
  { name: "Rift Ambush", limit: 14, squads: [["raider", 4, 94, 0.25], ["gunship", 3, 63, 2.25]] },
  { name: "Flagship Screen", limit: 15, squads: [["gunship", 3, 64, 0.25], ["scout", 4, 136, 1.4], ["raider", 2, 106, 4.4]] },
];

const CRAFT = {
  scout: { hull: 1, radius: 15, points: 100, cadence: 3.7, speed: 111 },
  raider: { hull: 1, radius: 16, points: 150, cadence: 3.05, speed: 147 },
  gunship: { hull: 2, radius: 20, points: 220, cadence: 4.05, speed: 125 },
};
const WINDUP = 0.68;
const BOOST_COOLDOWN = 3.1;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function startPatrol(index) {
  const sector = SECTORS[index];
  const enemies = sector.squads.flatMap(([type, count, y, start], row) =>
    Array.from({ length: count }, (_, slot) => {
      const col = slot - (count - 1) / 2;
      const x = 0.5 + col * Math.min(0.23, 0.66 / count);
      const enter = start + slot * 0.2;
      return {
        type, x, y: -30, home: x, depth: y, enter,
        seed: row * 2.15 + slot * 0.8, nextShot: enter + 2 + slot * (type === "gunship" ? 0.76 : 0.46),
        hull: CRAFT[type].hull, flash: 0, aim: null,
        drop: slot === 0 ? (row === 0 ? "shield" : "overdrive") : null,
      };
    }));
  return {
    index, limit: sector.limit, elapsed: 0, clearedAt: null,
    enemies, total: enemies.length, kills: 0, combo: 0, comboTime: 0, points: 0,
    pilot: { x: 0.5, y: 296, tilt: 0, boost: 0, cooldown: 0, dashX: 0, dashY: 0, guard: 0, reload: 0, overdrive: 0 },
    bolts: [], hostile: [], drops: [],
  };
}

function enemyPose(enemy, time, width) {
  const age = time - enemy.enter;
  const raider = enemy.type === "raider";
  const drift = Math.sin(age * (raider ? 2.15 : 0.94) + enemy.seed);
  const dive = raider ? Math.max(0, Math.sin(age * 1.45 + enemy.seed)) ** 2 * 63 : 0;
  const entry = clamp(age / 0.92, 0, 1);
  enemy.x = clamp(enemy.home + drift * Math.min(raider ? 0.105 : 0.08, (raider ? 89 : 61) / width), 0.07, 0.93);
  enemy.y = -34 + (enemy.depth + 34 + dive + Math.sin(age * 1.9 + enemy.seed) * 9) * (1 - (1 - entry) ** 3);
}

function shoot(patrol, width, aim) {
  const ship = patrol.pilot;
  const angle = aim ? Math.atan2(clamp(aim.y - ship.y, -350, -18), aim.x - ship.x * width) : -Math.PI / 2;
  const spread = ship.overdrive > 0 ? [-0.22, 0, 0.22] : [0];
  for (const offset of spread) {
    const heading = angle + offset;
    const dx = Math.cos(heading), dy = Math.sin(heading);
    patrol.bolts.push({ x: ship.x + dx * 25 / width, y: ship.y + dy * 25, vx: dx * 433, vy: dy * 433 });
  }
  ship.reload = ship.overdrive > 0 ? 0.125 : 0.19;
}

function near(object, target, width, radius) {
  return ((object.x - target.x) * width) ** 2 + (object.y - target.y) ** 2 < radius ** 2;
}

function travel(bolt, width, dt) {
  bolt.x += bolt.vx * dt / width;
  bolt.y += bolt.vy * dt;
  return bolt.x > -0.02 && bolt.x < 1.02 && bolt.y > -12 && bolt.y < FLIGHT_HEIGHT + 14;
}

function moveAndFire(patrol, width, dt, input, emit) {
  const ship = patrol.pilot;
  for (const timer of ["boost", "cooldown", "guard", "reload", "overdrive"]) ship[timer] = Math.max(0, ship[timer] - dt);
  const length = Math.max(1, Math.hypot(input.x, input.y));
  const x = input.x / length, y = input.y / length;
  if (input.boost && !ship.cooldown) {
    const direction = Math.hypot(x, y);
    ship.dashX = direction > 0.1 ? x / direction : ship.x < 0.5 ? 1 : -1;
    ship.dashY = direction > 0.1 ? y / direction : 0;
    ship.boost = 0.24;
    ship.cooldown = BOOST_COOLDOWN;
    emit("boost", ship);
  }
  const boosting = ship.boost > 0;
  const margin = Math.min(0.15, 29 / width);
  ship.x = clamp(ship.x + (boosting ? ship.dashX * 650 : x * 304) * dt / width, margin, 1 - margin);
  ship.y = clamp(ship.y + (boosting ? ship.dashY * 550 : y * 242) * dt, 158, 307);
  ship.tilt += ((boosting ? ship.dashX : x) * 0.49 - ship.tilt) * Math.min(1, dt * 12);
  if (input.fire && !ship.reload) {
    shoot(patrol, width, input.aim);
    emit("fire", ship);
  }
}

function updateEnemies(patrol, width, dt) {
  for (const enemy of patrol.enemies) {
    if (enemy.hull <= 0 || patrol.elapsed < enemy.enter) continue;
    enemyPose(enemy, patrol.elapsed, width);
    enemy.flash = Math.max(0, enemy.flash - dt);
    if (patrol.elapsed >= enemy.nextShot) {
      const { speed, cadence } = CRAFT[enemy.type];
      const angles = enemy.type === "gunship" ? [-0.27, 0, 0.27] : [0];
      for (const spread of angles) {
        const angle = (enemy.aim ?? Math.PI / 2) + spread;
        patrol.hostile.push({ x: enemy.x, y: enemy.y + 12, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
      }
      enemy.nextShot += cadence;
      enemy.aim = null;
    } else if (enemy.aim === null && patrol.elapsed >= enemy.nextShot - WINDUP) {
      const ship = patrol.pilot;
      enemy.aim = Math.atan2(Math.max(34, ship.y - enemy.y), (ship.x - enemy.x) * width);
    }
  }
}

function damageEnemy(patrol, enemy, emit) {
  enemy.hull--;
  enemy.flash = 0.14;
  if (enemy.hull > 0) {
    emit("armor", enemy);
    return;
  }
  patrol.kills++;
  patrol.combo++;
  patrol.comboTime = 2.6;
  const points = CRAFT[enemy.type].points + Math.min(patrol.combo - 1, 5) * 35;
  patrol.points += points;
  if (enemy.drop) patrol.drops.push({ x: enemy.x, y: enemy.y, type: enemy.drop });
  emit("kill", enemy, points);
}

// Small physics steps keep fast bolts from crossing a hitbox between rendered frames.
export function stepPatrol(patrol, width, dt, input, flight, maxShields, emit) {
  const steps = Math.max(1, Math.ceil(dt * 90));
  const step = dt / steps;
  const ship = patrol.pilot;
  for (let frame = 0; frame < steps; frame++) {
    patrol.elapsed += step;
    patrol.comboTime = Math.max(0, patrol.comboTime - step);
    if (!patrol.comboTime) patrol.combo = 0;
    moveAndFire(patrol, width, step, input, emit);
    if (patrol.clearedAt === null) updateEnemies(patrol, width, step);
    patrol.bolts = patrol.bolts.filter((bolt) => {
      if (!travel(bolt, width, step)) return false;
      const enemy = patrol.enemies.find((target) => target.hull > 0 && target.y > 5 &&
        near(bolt, target, width, CRAFT[target.type].radius));
      if (!enemy) return true;
      damageEnemy(patrol, enemy, emit);
      return false;
    });
    patrol.hostile = patrol.hostile.filter((bolt) => {
      if (!travel(bolt, width, step)) return false;
      if (!near(bolt, ship, width, 17)) return true;
      if (!ship.boost && !ship.guard) {
        ship.guard = 1.1;
        patrol.combo = 0;
        if (flight.shields) {
          flight.shields--;
          emit("shield", ship);
        } else {
          flight.hull--;
          emit("hurt", ship);
        }
      }
      return false;
    });
    patrol.drops = patrol.drops.filter((drop) => {
      drop.y += step * 91;
      if (drop.y > 357) return false;
      if (!near(drop, ship, width, 27)) return true;
      if (drop.type === "shield") {
        if (flight.shields === maxShields) patrol.points += 100;
        else flight.shields++;
      } else ship.overdrive = 5;
      emit("pickup", drop);
      return false;
    });
    if (flight.hull <= 0) return "lost";
    if (patrol.clearedAt === null && patrol.kills === patrol.total) {
      patrol.clearedAt = patrol.elapsed;
      patrol.points += 250;
      patrol.hostile = [];
      emit("cleared", ship);
    }
    if (patrol.clearedAt !== null ? patrol.elapsed - patrol.clearedAt >= 1.8 : patrol.elapsed >= patrol.limit) {
      return "complete";
    }
  }
  return null;
}
