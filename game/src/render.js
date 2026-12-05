// All drawing: parallax starfield, nebulas, planets, stations, ship, scan beams,
// particles, site labels and the corner sector map. Art is canvas only, no assets.

import { WORLD, PLANET_KINDS } from './config.js';
import { clamp, wrap } from './random.js';
import { drawShip, drawShipGlyph } from './ship.js';

const SPRITE_SCALE = 1.6;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = new Map();
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  spriteFor(site) {
    let sprite = this.sprites.get(site.id);
    if (!sprite) {
      sprite = buildSiteSprite(site);
      this.sprites.set(site.id, sprite);
    }
    return sprite;
  }

  draw(game, time) {
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Background wash.
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#050b16');
    bg.addColorStop(0.55, '#04080f');
    bg.addColorStop(1, '#0a0a18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    this.layers = game.world.starLayers;
    this.drawStars(ctx, game.camera, time);

    const zoom = game.camera.zoom ?? 1;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-game.camera.x, -game.camera.y);

    this.drawNebulas(ctx, game.world);
    this.drawGrid(ctx, game.camera, w, h, zoom);
    this.drawWorldSites(ctx, game, time);
    this.drawMarker(ctx, game, time);
    this.drawScan(ctx, game, time);
    this.drawPulses(ctx, game);
    this.drawParticles(ctx, game);
    this.drawScannerRing(ctx, game, time);

    if (game.ship) drawShip(ctx, game.ship, time);

    this.drawSiteLabels(ctx, game);
    ctx.restore();

    if (game.state === 'play') this.drawMinimap(ctx, game, time);

    // Frame furniture.
    ctx.strokeStyle = 'rgba(126,226,214,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 64); ctx.lineTo(w, 64);
    ctx.stroke();
    this.drawCorners(ctx, w, h);
  }

  drawStars(ctx, camera, time) {
    const { w, h } = this;
    const tileW = 1400;
    const tileH = 900;
    for (const layer of (this.layers || [])) {
      const ox = wrap(-camera.x * layer.p, tileW);
      const oy = wrap(-camera.y * layer.p, tileH);
      for (const star of layer.stars) {
        for (let ty = -1; ty <= Math.ceil(h / tileH); ty++) {
          for (let tx = -1; tx <= Math.ceil(w / tileW); tx++) {
            const x = star.x + ox + tx * tileW;
            const y = star.y + oy + ty * tileH;
            if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
            const twinkle = 0.72 + 0.28 * Math.sin(time * 1.4 + star.tw);
            ctx.fillStyle = star.warm ? `rgba(255,220,180,${star.a * twinkle})` : `rgba(214,238,255,${star.a * twinkle})`;
            const s = star.s;
            ctx.fillRect(x, y, s, s);
            if (s > 1.9) {
              ctx.fillStyle = `rgba(140,220,255,${star.a * twinkle * 0.18})`;
              ctx.fillRect(x - s, y - s * 0.3, s * 3, s * 0.6);
              ctx.fillRect(x - s * 0.3, y - s, s * 0.6, s * 3);
            }
          }
        }
      }
    }
  }

  drawNebulas(ctx, world) {
    for (const n of world.nebulas) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, n.color);
      g.addColorStop(0.55, n.color.replace(/0\.\d+\)$/, '0.06)'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
  }

  drawGrid(ctx, camera, w, h, zoom) {
    const step = 240;
    const left = camera.x - w / 2 / zoom;
    const right = camera.x + w / 2 / zoom;
    const top = camera.y - h / 2 / zoom;
    const bottom = camera.y + h / 2 / zoom;
    ctx.strokeStyle = 'rgba(110,190,200,0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(left / step) * step; x < right; x += step) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
    }
    for (let y = Math.floor(top / step) * step; y < bottom; y += step) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(120,190,200,0.09)';
    ctx.font = '9px ui-monospace, monospace';
    for (let x = Math.floor(left / step) * step; x < right; x += step * 2) {
      for (let y = Math.floor(top / step) * step; y < bottom; y += step * 2) {
        ctx.fillText(`${Math.round(x / 100)},${Math.round(y / 100)}`, x + 6, y + 13);
      }
    }
  }

  drawWorldSites(ctx, game, time) {
    const sites = game.world.sites.slice().sort((a, b) => a.y - b.y);
    for (const site of sites) {
      this.drawSiteGlow(ctx, site, time);
      const sprite = this.spriteFor(site);
      const size = sprite.size;
      if (site.type === 'station') {
        ctx.save();
        ctx.translate(site.x, site.y);
        ctx.rotate(time * site.spin * 0.4);
        ctx.strokeStyle = 'rgba(126,226,214,0.18)';
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 16]);
        ctx.beginPath();
        ctx.arc(0, 0, site.radius + 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.drawImage(sprite.canvas, site.x - size / 2, site.y - size / 2, size, size);
      if (site.chart && site.scanned) this.drawChartBadge(ctx, site, time);
    }

    // Far Beacon sits above the wreck field, always visible at the map's edge.
    const beacon = game.world.beacon;
    this.drawBeacon(ctx, beacon, time, game.ship ? game.ship.charts : 0);
  }

  drawSiteGlow(ctx, site, time) {
    const reveal = site.revealed ? 1 : 0.55;
    const pulse = 0.85 + Math.sin(time * 1.3 + site.x * 0.01) * 0.15;
    const r = site.radius * (site.type === 'comet' ? 2.6 : 1.9);
    const g = ctx.createRadialGradient(site.x, site.y, site.radius * 0.5, site.x, site.y, r);
    let color = '116,243,226';
    if (site.chart && !site.scanned) color = '255,203,114';
    if (site.scanned) color = '120,200,255';
    if (site.type === 'station') color = '255,180,120';
    g.addColorStop(0, `rgba(${color},${0.16 * reveal * pulse})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(site.x, site.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawChartBadge(ctx, site, time) {
    const y = site.y - site.radius - 26 + Math.sin(time * 2) * 2;
    ctx.save();
    ctx.translate(site.x, y);
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,203,114,0.16)';
    ctx.strokeStyle = 'rgba(255,217,138,0.9)';
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 1);
    ctx.restore();
  }

  drawBeacon(ctx, beacon, time, charts) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    const glowR = 190 + pulse * 40;
    const color = beacon.active ? '255,217,138' : '130,150,180';
    const g = ctx.createRadialGradient(beacon.x, beacon.y, 20, beacon.x, beacon.y, glowR);
    g.addColorStop(0, `rgba(${color},${beacon.active ? 0.28 : 0.12})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(beacon.x - glowR, beacon.y - glowR, glowR * 2, glowR * 2);

    ctx.save();
    ctx.translate(beacon.x, beacon.y);
    if (beacon.active) {
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.35 + i / 3) % 1;
        ctx.strokeStyle = `rgba(255,217,138,${0.5 * (1 - t)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 70 + t * 170, 0, Math.PI * 2);
        ctx.stroke();
      }
      const beam = ctx.createLinearGradient(0, 40, 0, -420);
      beam.addColorStop(0, 'rgba(255,230,170,0.45)');
      beam.addColorStop(1, 'rgba(255,230,170,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-10, 30);
      ctx.lineTo(-34, -420);
      ctx.lineTo(34, -420);
      ctx.lineTo(10, 30);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#111a28';
    ctx.strokeStyle = beacon.active ? '#ffd98a' : '#5d7086';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-34, 44);
    ctx.lineTo(-20, -96);
    ctx.lineTo(0, -116);
    ctx.lineTo(20, -96);
    ctx.lineTo(34, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Six chart sockets climb the spire.
    for (let i = 0; i < 6; i++) {
      const y = 22 - i * 20;
      const lit = beacon.active || i < (charts || 0);
      ctx.beginPath();
      ctx.arc(0, y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = lit ? 'rgba(255,217,138,0.95)' : 'rgba(120,150,180,0.35)';
      ctx.fill();
      if (lit) {
        ctx.beginPath();
        ctx.arc(0, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,217,138,0.12)';
        ctx.fill();
      }
    }

    // Base ring.
    ctx.beginPath();
    ctx.ellipse(0, 48, 52, 13, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(150,190,200,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  drawMarker(ctx, game, time) {
    const marker = game.marker;
    if (!marker) return;
    const ship = game.ship;
    const dx = marker.x - ship.x;
    const dy = marker.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 40) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,203,114,0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 14]);
    ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(marker.x, marker.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(marker.x, marker.y);
    ctx.rotate(time * 0.5);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(18, 0);
      ctx.strokeStyle = 'rgba(255,203,114,0.85)';
      ctx.stroke();
    }
    ctx.restore();

    const label = `${Math.round(dist)} m`;
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,203,114,0.75)';
    ctx.fillText(label, marker.x, marker.y + 34);
  }

  drawScan(ctx, game, time) {
    const scan = game.scan;
    if (!scan) return;
    const site = scan.site;
    const ship = game.ship;
    const p = clamp(scan.t / scan.dur, 0, 1);
    const dx = site.x - ship.x;
    const dy = site.y - ship.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    ctx.save();
    const beam = ctx.createLinearGradient(ship.x, ship.y, site.x, site.y);
    beam.addColorStop(0, 'rgba(116,243,226,0.0)');
    beam.addColorStop(0.35, 'rgba(116,243,226,0.5)');
    beam.addColorStop(1, 'rgba(180,255,246,0.95)');
        ctx.strokeStyle = beam;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ship.x + ux * 22, ship.y + uy * 22);
    ctx.lineTo(site.x - ux * site.radius, site.y - uy * site.radius);
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.globalAlpha = 1;

    const r = site.radius + 30;
    ctx.strokeStyle = 'rgba(126,226,214,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(site.x, site.y, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(126,226,214,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(site.x, site.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawPulses(ctx, game) {
    for (const p of game.pulses) {
      const t = clamp(p.t / p.dur, 0, 1);
      ctx.strokeStyle = `rgba(${p.color},${0.5 * (1 - t)})`;
      ctx.lineWidth = 2 * (1 - t) + 0.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * t, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawParticles(ctx, game) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of game.particles) {
      const t = p.life / p.maxLife;
      ctx.fillStyle = `rgba(${p.color},${t * p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawScannerRing(ctx, game, time) {
    const ship = game.ship;
    if (!ship) return;
    const range = 200;
    ctx.save();
    ctx.strokeStyle = 'rgba(116,243,226,0.11)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 12]);
    ctx.lineDashOffset = time * 8;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawSiteLabels(ctx, game) {
    const cam = game.camera;
    const zoom = cam.zoom ?? 1;
    for (const site of game.world.sites) {
      // Labels never poke out from under the HUD panels or off the frame.
      const sx = (site.x - cam.x) * zoom + this.w / 2;
      const sy = (site.y - cam.y) * zoom + this.h / 2;
      if (sx < -70 || sx > this.w + 70 || sy < -70 || sy > this.h + 70) continue;
      if (sx < 320 && sy > this.h - 220) continue;
      if (sx > this.w - 350) continue;
      const reveal = site.revealed;
      const near = game.ship && Math.hypot(game.ship.x - site.x, game.ship.y - site.y) < site.radius + 320;
      if (!reveal && !near) continue;
      const y = site.type === 'station' || site.type === 'field' ? site.y - site.radius - 30 : site.y + site.radius + 18;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '600 11px ui-monospace, monospace';
      let title = site.name;
      let sub = site.label;
      if (!site.scanned) {
        title = reveal ? site.name : 'UNKNOWN CONTACT';
        sub = reveal ? 'UNSCANNED · ' + site.label : 'SIGNAL UNRESOLVED';
      } else {
        sub = 'CHARTED';
      }
      ctx.fillStyle = 'rgba(4,10,18,0.55)';
      const width = Math.max(ctx.measureText(title).width, ctx.measureText(sub).width) + 16;
      ctx.fillRect(site.x - width / 2, y - 11, width, 25);
      ctx.fillStyle = site.scanned ? '#b9d6e8' : site.revealed ? '#8fb4c8' : '#667c92';
      ctx.fillText(title, site.x, y);
      ctx.font = '9px ui-monospace, monospace';
      ctx.fillStyle = site.scanned ? 'rgba(116,243,226,0.6)' : 'rgba(123,143,166,0.55)';
      ctx.fillText(sub, site.x, y + 11);
      ctx.restore();
    }
  }

  drawMinimap(ctx, game, time) {
    const w = 214;
    const h = 148;
    const x = 22;
    const y = this.h - h - 22;
    const world = game.world;
    const sx = (w - 20) / WORLD.width;
    const sy = (h - 26) / WORLD.height;
    const s = Math.min(sx, sy);
    const ox = x + 10 + ((w - 20) - WORLD.width * s) / 2;
    const oy = y + 20;

    ctx.save();
    ctx.fillStyle = 'rgba(6,13,23,0.82)';
    ctx.strokeStyle = 'rgba(126,226,214,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect?.(x, y, w, h, 4);
    if (!ctx.roundRect) ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();

    ctx.font = '8.5px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(126,226,214,0.6)';
    ctx.fillText('SECTOR MAP', x + 10, y + 13);

    ctx.fillStyle = 'rgba(126,226,214,0.05)';
    ctx.fillRect(ox, oy, WORLD.width * s, WORLD.height * s);

    for (const site of world.sites) {
      const px = ox + site.x * s;
      const py = oy + site.y * s;
      if (!site.revealed) continue;
      ctx.beginPath();
      ctx.arc(px, py, site.scanned ? 2.6 : 1.9, 0, Math.PI * 2);
      ctx.fillStyle = site.scanned ? 'rgba(116,243,226,0.9)' : 'rgba(170,210,230,0.55)';
      ctx.fill();
      if (site.chart && site.scanned) {
        ctx.fillStyle = 'rgba(255,203,114,0.95)';
        ctx.fillRect(px - 1.2, py - 4.5, 2.4, 2.4);
      }
    }

    const beacon = world.beacon;
    const bx = ox + beacon.x * s;
    const by = oy + beacon.y * s;
    const bp = 0.6 + Math.sin(time * 3) * 0.4;
    ctx.fillStyle = beacon.active ? `rgba(255,217,138,${bp})` : 'rgba(150,170,190,0.5)';
    ctx.fillRect(bx - 1.5, by - 5, 3, 7);

    if (game.marker) {
      ctx.strokeStyle = 'rgba(255,203,114,0.6)';
      ctx.beginPath();
      ctx.arc(ox + game.marker.x * s, oy + game.marker.y * s, 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (game.ship) {
      drawShipGlyph(ctx, ox + game.ship.x * s, oy + game.ship.y * s, game.ship.angle, 4.4, '#ffd98a');
    }
    ctx.restore();
  }

  drawCorners(ctx, w, h) {
    ctx.strokeStyle = 'rgba(126,226,214,0.28)';
    ctx.lineWidth = 1.5;
    const m = 12;
    const len = 22;
    for (const [cx, cy, dx, dy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * len);
      ctx.stroke();
    }
  }
}

// --- sprite building -------------------------------------------------------

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size);
  return c;
}

function buildSiteSprite(site) {
  const pad = Math.ceil(site.radius * 0.95 + 26);
  const size = site.radius * 2 + pad * 2;
  const c = makeCanvas(size * SPRITE_SCALE);
  const ctx = c.getContext('2d');
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  const cx = size / 2;
  const cy = size / 2;

  if (site.type === 'planet') drawPlanetSprite(ctx, site, cx, cy);
  else if (site.type === 'station') drawStationSprite(ctx, site, cx, cy);
  else if (site.type === 'field') drawFieldSprite(ctx, site, cx, cy);
  else drawCometSprite(ctx, site, cx, cy);

  return { canvas: c, size };
}

function drawPlanetSprite(ctx, site, cx, cy) {
  const kind = PLANET_KINDS[site.kind] ?? PLANET_KINDS.verdant;
  const r = site.radius;
  const rng = mulberry(site.seed);

  // Atmosphere halo.
  const halo = ctx.createRadialGradient(cx, cy, r * 0.94, cx, cy, r * 1.5);
  halo.addColorStop(0, kind.haze);
  halo.addColorStop(0.5, kind.haze.replace(/[\d.]+\)$/, '0.06)'));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Ring back half.
  if (site.ringed) {
    drawPlanetRing(ctx, site, cx, cy, r, Math.PI, Math.PI * 2, 0.3);
  }

  // Sunlit body: light from the upper left, falling to deep shadow at the lower right.
  const body = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.44, r * 0.05, cx + r * 0.18, cy + r * 0.22, r * 1.2);
  body.addColorStop(0, lighten(kind.body[0], 0.42));
  body.addColorStop(0.28, kind.body[0]);
  body.addColorStop(0.66, kind.body[1]);
  body.addColorStop(1, kind.body[2]);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = body;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Surface character.
  if (site.kind === 'violet') {
    for (let i = 0; i < 8; i++) {
      const yy = cy - r + (i / 8) * r * 2 + rng() * 8;
      const hgt = r * (0.05 + rng() * 0.11);
      ctx.beginPath();
      ctx.ellipse(cx + (rng() - 0.5) * r * 0.35, yy, r * 1.15, hgt, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(245,230,255,0.22)' : 'rgba(36,16,70,0.3)';
      ctx.fill();
    }
    // Storm eye.
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.28, cy + r * 0.25, r * 0.23, r * 0.12, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,225,250,0.3)';
    ctx.fill();
  } else if (site.kind === 'ice') {
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + (rng() - 0.5) * r * 1.8, cy + (rng() - 0.5) * r * 1.8, r * (0.12 + rng() * 0.32), r * (0.03 + rng() * 0.05), rng() * 3, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.4)' : 'rgba(220,248,255,0.22)';
      ctx.fill();
    }
  } else if (site.kind === 'cinder') {
    for (let i = 0; i < 13; i++) {
      ctx.beginPath();
      ctx.arc(cx + (rng() - 0.5) * r * 1.75, cy + (rng() - 0.5) * r * 1.75, r * (0.03 + rng() * 0.1), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20,18,24,0.4)';
      ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const ang = rng() * Math.PI * 2;
      const len = r * (0.3 + rng() * 0.45);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r * 0.2, cy + Math.sin(ang) * r * 0.2);
      ctx.lineTo(cx + Math.cos(ang + 0.4) * len, cy + Math.sin(ang + 0.4) * len);
      ctx.strokeStyle = 'rgba(255,130,60,0.6)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  } else if (site.kind === 'verdant') {
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + (rng() - 0.5) * r * 1.7, cy + (rng() - 0.5) * r * 1.7, r * (0.14 + rng() * 0.24), r * (0.07 + rng() * 0.08), rng() * 3, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(200,255,190,0.26)' : 'rgba(8,60,60,0.32)';
      ctx.fill();
    }
    // Cloud belts.
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + (rng() - 0.5) * r, cy + (rng() - 0.5) * r * 1.4, r * (0.35 + rng() * 0.35), r * 0.045, rng() * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(cx + (rng() - 0.5) * r * 1.8, cy + (rng() - 0.5) * r * 1.8, r * (0.04 + rng() * 0.13), 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(90,40,30,0.35)' : 'rgba(255,190,140,0.14)';
      ctx.fill();
    }
  }

  // Night side: a soft terminator rather than a black disc.
  const night = ctx.createLinearGradient(cx - r * 0.75, cy - r * 0.8, cx + r * 0.95, cy + r * 0.85);
  night.addColorStop(0, 'rgba(3,7,14,0)');
  night.addColorStop(0.42, 'rgba(3,7,14,0.02)');
  night.addColorStop(0.72, 'rgba(3,7,14,0.42)');
  night.addColorStop(1, 'rgba(2,5,11,0.82)');
  ctx.fillStyle = night;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Shoreline of light where day meets night.
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.12, cy + r * 0.06, r * 0.92, r * 0.95, 0.2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(180,240,255,0.10)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // Bright rim on the sunward edge plus an atmosphere line.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.5, Math.PI * 0.72, Math.PI * 1.58);
  ctx.strokeStyle = kind.rim;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  // Ring front half.
  if (site.ringed) {
    drawPlanetRing(ctx, site, cx, cy, r, 0, Math.PI, 0.5);
  }
}

function drawPlanetRing(ctx, site, cx, cy, r, from, to, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(site.tilt);
  ctx.scale(1, 0.3);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.42 + i * 0.12), from, to);
    ctx.strokeStyle = `rgba(240,232,250,${alpha * (0.75 - i * 0.14)})`;
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
  }
  ctx.restore();
}

function lighten(hex, amount) {
  const v = hex.replace('#', '');
  const r = parseInt(v.slice(0, 2), 16);
  const g = parseInt(v.slice(2, 4), 16);
  const b = parseInt(v.slice(4, 6), 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

function drawStationSprite(ctx, site, cx, cy) {
  const r = site.radius;
  const rng = mulberry(site.seed);
  ctx.save();
  ctx.translate(cx, cy);

  // Solar arms.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * r * 0.95, 0);
    ctx.beginPath();
    ctx.rect(side < 0 ? -r * 0.85 : 0, -r * 0.26, r * 0.85, r * 0.52);
    ctx.fillStyle = 'rgba(32,58,86,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(126,226,214,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((side < 0 ? -r * 0.85 : 0) + (i * r * 0.85) / 4, -r * 0.26);
      ctx.lineTo((side < 0 ? -r * 0.85 : 0) + (i * r * 0.85) / 4, r * 0.26);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Spine.
  ctx.fillStyle = '#26313f';
  ctx.fillRect(-r * 1.05, -r * 0.14, r * 2.1, r * 0.28);
  ctx.strokeStyle = 'rgba(160,190,210,0.35)';
  ctx.strokeRect(-r * 1.05, -r * 0.14, r * 2.1, r * 0.28);

  // Habitat ring.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = '#48586a';
  ctx.lineWidth = r * 0.13;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,203,114,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.79, 0, Math.PI * 2);
  ctx.stroke();

  // Hub.
  const hub = ctx.createLinearGradient(-r * 0.4, -r * 0.4, r * 0.4, r * 0.4);
  hub.addColorStop(0, '#9fb4c8');
  hub.addColorStop(0.5, '#5c7086');
  hub.addColorStop(1, '#2a3745');
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = hub;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,18,28,0.8)';
  ctx.stroke();

  // Lit windows.
  const rng2 = mulberry(site.seed + 7);
  for (let i = 0; i < 14; i++) {
    const a = rng2() * Math.PI * 2;
    const rad = r * (0.5 + rng2() * 0.26);
    const lit = rng2() < 0.5;
    ctx.fillStyle = lit ? 'rgba(255,203,114,0.9)' : 'rgba(20,32,44,0.9)';
    ctx.fillRect(Math.cos(a) * rad - 1.4, Math.sin(a) * rad - 1, 2.8, 2);
  }

  // Antenna and broken module.
  ctx.strokeStyle = 'rgba(190,210,225,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.4);
  ctx.lineTo(0, -r * 1.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -r * 1.25, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ff7a5c';
  ctx.fill();

  if (site.broken) {
    ctx.save();
    ctx.translate(-r * 0.5, r * 0.85);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = '#4a5866';
    ctx.fillRect(-r * 0.16, -r * 0.16, r * 0.32, r * 0.3);
    ctx.strokeStyle = 'rgba(255,140,90,0.5)';
    ctx.strokeRect(-r * 0.16, -r * 0.16, r * 0.32, r * 0.3);
    ctx.restore();
  }
  ctx.restore();
}

function drawFieldSprite(ctx, site, cx, cy) {
  const r = site.radius;
  const rng = mulberry(site.seed);
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const d = r * (0.25 + rng() * 0.75);
    const rr = r * (0.1 + rng() * 0.24);
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    ctx.beginPath();
    const sides = 5 + Math.floor(rng() * 3);
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2;
      const rad = rr * (0.72 + rng() * 0.45);
      const vx = px + Math.cos(ang) * rad;
      const vy = py + Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(px - rr, py - rr, px + rr, py + rr);
    grad.addColorStop(0, '#8c8f9c');
    grad.addColorStop(0.55, '#565c6b');
    grad.addColorStop(1, '#20242e');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,210,230,0.18)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    if (rng() < 0.3) {
      ctx.beginPath();
      ctx.arc(px + rr * 0.2, py - rr * 0.2, rr * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200,245,255,0.6)';
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCometSprite(ctx, site, cx, cy) {
  const r = site.radius;
  const rng = mulberry(site.seed);
  ctx.save();
  ctx.translate(cx, cy);

  const tail = ctx.createLinearGradient(0, 0, r * 4.4, -r * 2.4);
  tail.addColorStop(0, 'rgba(200,245,255,0.45)');
  tail.addColorStop(0.45, 'rgba(140,220,255,0.14)');
  tail.addColorStop(1, 'rgba(140,220,255,0)');
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r * 0.6);
  ctx.quadraticCurveTo(r * 2.2, -r * 1.6 * site.tail, r * 4.6, -r * 2.2 * site.tail);
  ctx.quadraticCurveTo(r * 2.4, -r * 0.2, r * 0.3, r * 0.7);
  ctx.closePath();
  ctx.fillStyle = tail;
  ctx.fill();

  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
  body.addColorStop(0, '#f2ffff');
  body.addColorStop(0.5, '#a8e0f5');
  body.addColorStop(1, '#28506c');
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2;
    const rad = r * (0.75 + rng() * 0.4);
    const vx = Math.cos(ang) * rad;
    const vy = Math.sin(ang) * rad;
    if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
