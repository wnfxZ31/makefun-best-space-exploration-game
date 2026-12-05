// Ship flight model and silhouette: inertia, thrust, retro burn, and the little
// salvage tug the whole game hangs off.

import { TUNING, WORLD } from './config.js';
import { clamp } from './random.js';

export function createShip(start) {
  return {
    x: start.x,
    y: start.y,
    vx: 0,
    vy: 0,
    angle: -0.6,
    fuel: start.fuel,
    cargo: start.cargo,
    charts: 0,
    thrust: 0,       // -1 .. 1, smoothed for the engine flame
    retro: false,
    scanning: false,
    dockedAt: null,
    travelled: 0,
  };
}

/** Advances the ship one step. Returns false when the ship cannot thrust for lack of fuel. */
export function updateShip(ship, dt, controls) {
  let burning = false;
  const turn = (controls.left ? -1 : 0) + (controls.right ? 1 : 0);
  ship.angle += turn * TUNING.turnRate * dt;

  let accel = 0;
  if (controls.thrust && ship.fuel > 0) {
    accel = TUNING.thrustAccel;
    ship.fuel = Math.max(0, ship.fuel - TUNING.fuelPerSecond * dt);
    burning = true;
  } else if (controls.retro && ship.fuel > 0) {
    accel = -TUNING.retroAccel;
    ship.fuel = Math.max(0, ship.fuel - TUNING.retroFuelPerSecond * dt);
    burning = true;
  }

  if (accel !== 0) {
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
  }

  // Space has no brakes, but the Verge has dust; a slow exponential damping keeps drifting readable.
  const damp = Math.exp(-TUNING.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > TUNING.maxSpeed) {
    ship.vx = (ship.vx / speed) * TUNING.maxSpeed;
    ship.vy = (ship.vy / speed) * TUNING.maxSpeed;
  }

  const px = ship.x;
  const py = ship.y;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.travelled += Math.hypot(ship.x - px, ship.y - py);

  // Soft walls at the chart's edge.
  const margin = 60;
  if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.35; }
  if (ship.x > WORLD.width - margin) { ship.x = WORLD.width - margin; ship.vx = -Math.abs(ship.vx) * 0.35; }
  if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.35; }
  if (ship.y > WORLD.height - margin) { ship.y = WORLD.height - margin; ship.vy = -Math.abs(ship.vy) * 0.35; }

  ship.thrust += ((burning ? (accel > 0 ? 1 : -0.7) : 0) - ship.thrust) * Math.min(1, dt * 9);
  ship.retro = accel < 0;
  ship.scanning = Boolean(controls.scanning);
  return burning;
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Draws the tug in world space, facing along ship.angle. */
export function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.scale(1.22, 1.22);

  // Engine glow behind the hull.
  if (ship.thrust > 0.05) {
    const flare = 16 + ship.thrust * 30 + Math.sin(time * 42) * 4;
    const g = ctx.createLinearGradient(-18, 0, -18 - flare, 0);
    g.addColorStop(0, 'rgba(255,240,200,0.95)');
    g.addColorStop(0.35, 'rgba(255,190,110,0.75)');
    g.addColorStop(1, 'rgba(255,110,60,0)');
    ctx.save();
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(-16, -7);
    ctx.lineTo(-18 - flare, 0);
    ctx.lineTo(-16, 7);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  if (ship.retro) {
    ctx.save();
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(24, -5);
    ctx.lineTo(34 + Math.sin(time * 30) * 4, 0);
    ctx.lineTo(24, 5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(150,230,255,0.7)';
    ctx.fill();
    ctx.restore();
  }

  ctx.rotate(ship.angle);

  // Hull shadow / underside.
  ctx.beginPath();
  ctx.moveTo(23, 0);
  ctx.lineTo(4, -10);
  ctx.lineTo(-13, -12);
  ctx.lineTo(-21, -5);
  ctx.lineTo(-21, 5);
  ctx.lineTo(-13, 12);
  ctx.lineTo(4, 10);
  ctx.closePath();
  ctx.fillStyle = '#394a5d';
  ctx.fill();

  // Main hull plate.
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(3, -8);
  ctx.lineTo(-12, -9.5);
  ctx.lineTo(-18, -3.5);
  ctx.lineTo(-18, 3.5);
  ctx.lineTo(-12, 9.5);
  ctx.lineTo(3, 8);
  ctx.closePath();
  const hull = ctx.createLinearGradient(0, -10, 0, 10);
  hull.addColorStop(0, '#e6eef8');
  hull.addColorStop(0.45, '#a9bccd');
  hull.addColorStop(1, '#5b7086');
  ctx.fillStyle = hull;
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,26,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cargo pods on the flanks.
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? '#8c6a3f' : '#a07a49';
    ctx.fillRect(-9, side * 8.5 - 2.5, 13, 4.6);
    ctx.strokeStyle = 'rgba(20,14,6,0.6)';
    ctx.strokeRect(-9, side * 8.5 - 2.5, 13, 4.6);
  }

  // Amber stripe and cockpit glass.
  ctx.fillStyle = 'rgba(255,203,114,0.85)';
  ctx.fillRect(-11, -1.6, 18, 3.2);
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(7, -3.6);
  ctx.lineTo(7, 3.6);
  ctx.closePath();
  ctx.fillStyle = '#9ff7ec';
  ctx.fill();
  ctx.strokeStyle = 'rgba(116,243,226,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Antenna and tool arm.
  ctx.strokeStyle = '#c8d6e5';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(-15, -13);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-15, -13, 1.6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffcb72';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(14, 7);
  ctx.lineTo(22, 12);
  ctx.lineTo(26, 10);
  ctx.stroke();

  // Running lights.
  const blink = Math.sin(time * 4) > 0.4;
  ctx.beginPath();
  ctx.arc(-16, -10, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = blink ? '#ff7a5c' : 'rgba(255,122,92,0.25)';
  ctx.fill();

  ctx.restore();
}

/** A scale-free ship glyph for the minimap and screens. */
export function drawShipGlyph(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, size * 0.75);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, -size * 0.75);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function clampFuel(ship) {
  if (ship.fuel < 0) ship.fuel = 0;
  if (ship.fuel > TUNING.fuelMax) ship.fuel = TUNING.fuelMax;
}

export { clamp };
