// Game loop and state machine: title, play, paused, win and lose. Owns the HUD,
// the discovery log, scanning and the expedition rules.

import { TUNING, WORLD } from './config.js';
import { clamp } from './random.js';
import { generateWorld, revealNearby, scanRange, sectorLabel, logEntryFor } from './world.js';
import { createShip, updateShip, shipSpeed } from './ship.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('space');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new Audio();

const ui = {
  fuel: document.getElementById('fuel-value'),
  fuelBar: document.getElementById('fuel-bar'),
  cargo: document.getElementById('cargo-value'),
  charts: document.getElementById('charts-value'),
  scope: document.getElementById('scope-line'),
  logList: document.getElementById('log-list'),
  logCount: document.getElementById('log-count'),
  logEmpty: document.getElementById('log-empty'),
  footCargo: document.getElementById('foot-cargo'),
  footCharts: document.getElementById('foot-charts'),
  footBeacon: document.getElementById('foot-beacon'),
  prompt: document.getElementById('prompt'),
  banner: document.getElementById('banner'),
  title: document.getElementById('title-screen'),
  win: document.getElementById('win-screen'),
  lose: document.getElementById('lose-screen'),
  pause: document.getElementById('pause-screen'),
  winCargo: document.getElementById('win-cargo'),
  winSites: document.getElementById('win-sites'),
  winTime: document.getElementById('win-time'),
  loseCharts: document.getElementById('lose-charts'),
  loseCargo: document.getElementById('lose-cargo'),
  loseSites: document.getElementById('lose-sites'),
  loseDist: document.getElementById('lose-dist'),
  loseLine: document.getElementById('lose-line'),
};

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed'));

const game = {
  state: 'title',
  prevState: 'play',
  world: null,
  ship: null,
  camera: { x: 0, y: 0, zoom: 1 },
  particles: [],
  pulses: [],
  log: [],
  scan: null,
  marker: null,
  near: null,
  fuelOut: 0,
  time: 0,
  elapsed: 0,
  frozen: false,
  staged: false,
  banner: { text: '', until: 0 },
  emberAcc: 0,
  readyFrames: 0,
};

let lastFrame = performance.now();
let simTime = 0;

// ---- run lifecycle --------------------------------------------------------

function startRun(seed) {
  const worldSeed = Number.isFinite(seed) ? seed : Math.floor(Math.random() * 1e9);
  game.world = generateWorld(worldSeed);
  game.ship = createShip(game.world.start);
  game.camera = { x: game.ship.x + 120, y: game.ship.y, zoom: 1 };
  game.particles = [];
  game.pulses = [];
  game.log = [];
  game.scan = null;
  game.marker = null;
  game.near = null;
  game.fuelOut = 0;
  game.elapsed = 0;
  game.frozen = false;
  game.state = 'play';
  game.world.beacon.active = false;
  revealNearby(game.world, game.ship, 1150);
  for (const site of game.world.sites) {
    if (Math.hypot(site.x - game.ship.x, site.y - game.ship.y) < 700) site.revealed = true;
  }
  hideScreens();
  renderLog();
  updateHud(true);
  showBanner('EXPEDITION LOG OPEN — SIX CHARTS TO FIND', 3.2);
  window.__ready = true;
}

function hideScreens() {
  ui.title.classList.remove('show');
  ui.win.classList.remove('show');
  ui.lose.classList.remove('show');
  ui.pause.classList.remove('show');
}

function showWin() {
  if (game.state !== 'play') return;
  game.state = 'win';
  game.frozen = true;
  ui.winCargo.textContent = String(Math.round(game.ship.cargo));
  ui.winSites.textContent = `${game.world.sites.filter((s) => s.scanned).length} / ${game.world.sites.length}`;
  ui.winTime.textContent = formatTime(game.elapsed);
  ui.win.classList.add('show');
  ui.prompt.classList.remove('show');
  audio.win();
  setBanner('', 0);
  window.__ready = true;
}

function showLose(reason) {
  if (game.state !== 'play') return;
  game.state = 'lose';
  game.frozen = true;
  ui.loseCharts.textContent = `${game.ship.charts} / ${TUNING.chartCount}`;
  ui.loseCargo.textContent = String(Math.round(game.ship.cargo));
  ui.loseSites.textContent = `${game.world.sites.filter((s) => s.scanned).length} / ${game.world.sites.length}`;
  ui.loseDist.textContent = `${Math.round(game.ship.travelled / 10)} km`;
  ui.loseLine.textContent = reason || 'The last cell burns out and the Verge goes quiet. Your log is the only thing still transmitting.';
  ui.lose.classList.add('show');
  ui.prompt.classList.remove('show');
  audio.engine(0);
  audio.lose();
  setBanner('', 0);
  window.__ready = true;
}

// ---- interaction ---------------------------------------------------------

function nearestSite() {
  let best = null;
  let bestDist = Infinity;
  for (const site of game.world.sites) {
    const d = Math.hypot(game.ship.x - site.x, game.ship.y - site.y);
    if (d < scanRange(site) && d < bestDist) {
      best = site;
      bestDist = d;
    }
  }
  return best;
}

function beaconDistance() {
  const b = game.world.beacon;
  return Math.hypot(game.ship.x - b.x, game.ship.y - b.y);
}

function beginScan(site) {
  if (game.scan) return;
  if (game.ship.fuel < TUNING.scanFuel) {
    audio.denied();
    showBanner('SCANNER NEEDS 2 FUEL — CELLS DRY', 2.4);
    return;
  }
  game.ship.fuel = Math.max(0, game.ship.fuel - TUNING.scanFuel);
  game.scan = { site, t: 0, dur: TUNING.scanSeconds };
  audio.scanStart();
  showBanner(`SCANNING ${site.name.toUpperCase()}`, 1.4);
}

function completeScan(site) {
  game.scan = null;
  if (site.scanned) return;
  site.scanned = true;
  site.revealed = true;
  const gainFuel = Math.max(0, Math.round(site.fuel));
  const gainSalvage = Math.max(0, Math.round(site.salvage));
  game.ship.cargo += gainSalvage;
  game.ship.fuel = Math.min(TUNING.fuelMax, game.ship.fuel + gainFuel);

  const entry = logEntryFor(site);
  game.log.push(entry);
  addPulse(site.x, site.y, site.radius + 20, site.radius + 220, '126,226,214', 0.9);
  addBurst(site.x, site.y, site.chart ? '255,217,138' : '150,240,250', site.chart ? 34 : 20);
  audio.pickup();

  const nearby = revealNearby(game.world, site, TUNING.revealRadius);
  if (nearby.length > 0) {
    addPulse(site.x, site.y, site.radius + 40, TUNING.revealRadius, '150,200,255', 1.2);
  }

  if (site.chart) {
    game.ship.charts = Math.min(TUNING.chartCount, game.ship.charts + 1);
    audio.chart();
    if (game.ship.charts >= TUNING.chartCount) {
      game.world.beacon.active = true;
      for (const s of game.world.sites) s.revealed = true;
      game.log.push({
        name: 'Far Beacon coordinates',
        label: 'STAR CHART',
        lore: 'All six charts align. The beacon at the eastern edge of the Verge is transmitting a docking lattice. Fly there.',
        chart: true,
        salvage: 0,
        fuel: 0,
        final: true,
      });
      addPulse(game.world.beacon.x, game.world.beacon.y, 80, 620, '255,217,138', 2.2);
      showBanner('ALL SIX CHARTS — THE FAR BEACON IS AWAKE', 4);
    } else {
      showBanner(`STAR CHART RECOVERED — ${game.ship.charts} / ${TUNING.chartCount}`, 3);
    }
  } else {
    showBanner(`CHARTED ${site.name.toUpperCase()} — +${gainSalvage} SALVAGE +${gainFuel} FUEL`, 2.8);
  }

  renderLog();
  updateHud(true);
}

function tryInteract() {
  const site = game.near;
  if (game.scan) return;
  if (beaconDistance() < TUNING.beaconRange + game.world.beacon.radius) {
    if (game.ship.charts >= TUNING.chartCount) {
      showWin();
    } else {
      audio.denied();
      showBanner(`FAR BEACON LOCKED — ${game.ship.charts} / ${TUNING.chartCount} CHARTS`, 2.6);
    }
    return;
  }
  if (!site) {
    showBanner('NO CONTACT IN SCANNER RANGE', 1.8);
    return;
  }
  if (site.scanned) {
    audio.denied();
    showBanner(`${site.name.toUpperCase()} ALREADY CHARTED`, 1.8);
    return;
  }
  beginScan(site);
}

function setCourse(worldPoint, site) {
  game.marker = { x: worldPoint.x, y: worldPoint.y, site };
  if (site && !site.scanned) {
    if (site.revealed) showBanner(`COURSE SET — ${site.name.toUpperCase()} · ${Math.round(Math.hypot(site.x - game.ship.x, site.y - game.ship.y))} m`, 2);
    else showBanner('COURSE SET — UNRESOLVED CONTACT', 2);
  }
}

function onCanvasClick() {
  if (game.state !== 'play' || game.frozen) return;
  const world = screenToWorld(input.mouse.x, input.mouse.y);
  let hit = null;
  let bestDist = 60;
  for (const site of game.world.sites) {
    const d = Math.hypot(world.x - site.x, world.y - site.y);
    if (d < site.radius + 26 && d < bestDist) {
      hit = site;
      bestDist = d;
    }
  }
  const beacon = game.world.beacon;
  if (Math.hypot(world.x - beacon.x, world.y - beacon.y) < beacon.radius + 40) hit = beacon;
  if (hit && hit.type === 'beacon') {
    game.marker = { x: hit.x, y: hit.y, site: null };
    showBanner('COURSE SET — FAR BEACON', 2);
    return;
  }
  setCourse(hit ? { x: hit.x, y: hit.y } : world, hit);
}

function screenToWorld(sx, sy) {
  return {
    x: game.camera.x + (sx - window.innerWidth / 2) / game.camera.zoom,
    y: game.camera.y + (sy - window.innerHeight / 2) / game.camera.zoom,
  };
}

// ---- per-frame -----------------------------------------------------------

function update(dt) {
  game.time += dt;
  if (game.state === 'play' && !game.frozen) {
    game.elapsed += dt;
    const controls = input.controls();
    const burning = updateShip(game.ship, dt, controls);
    if (burning && game.ship.thrust > 0.1) emitExhaust(dt);
    audio.engine(game.ship.thrust > 0.05 ? Math.min(1, 0.3 + game.ship.thrust * 0.7) : 0);

    // Camera leads the ship a little so speed reads on screen.
    const leadX = game.ship.vx * 0.28;
    const leadY = game.ship.vy * 0.28;
    const targetX = game.ship.x + leadX;
    const targetY = game.ship.y + leadY;
    const k = 1 - Math.exp(-dt * 3.4);
    game.camera.x += (targetX - game.camera.x) * k;
    game.camera.y += (targetY - game.camera.y) * k;
    clampCamera();
    game.camera.zoom += (1 - game.camera.zoom) * Math.min(1, dt * 2);

    game.near = nearestSite();

    if (game.scan) {
      const site = game.scan.site;
      game.scan.t += dt;
      const d = Math.hypot(game.ship.x - site.x, game.ship.y - site.y);
      if (d > scanRange(site) + 34) {
        game.scan = null;
        showBanner('SCAN LOST — CONTACT OUT OF RANGE', 2);
        audio.denied();
      } else if (game.scan.t >= game.scan.dur) {
        completeScan(site);
      }
    }

    if (input.pressed('KeyE')) tryInteract();
    if (input.mouse.clicked) onCanvasClick();

    const speed = shipSpeed(game.ship);
    if (game.ship.fuel <= 0 && speed < 10) {
      game.fuelOut += dt;
      if (game.fuelOut > 0.8) showBanner('DRIVE COLD — FUEL EMPTY', 0.6);
      if (game.fuelOut > TUNING.strandedDelay) {
        showLose('The last cell burns out and the Verge goes quiet. Your log is the only thing still transmitting.');
      }
    } else {
      game.fuelOut = 0;
    }
  }

  if (game.state !== 'paused') {
    updateParticles(dt);
    for (const pulse of game.pulses) pulse.t += dt;
    game.pulses = game.pulses.filter((p) => p.t < p.dur);
  }

  updatePrompt();
  updateHud(false);
  if (game.banner.until && game.time > game.banner.until) setBanner('', 0);
}

function clampCamera() {
  const halfW = window.innerWidth / 2 / game.camera.zoom;
  const halfH = window.innerHeight / 2 / game.camera.zoom;
  const marginX = Math.min(halfW, WORLD.width / 2);
  const marginY = Math.min(halfH, WORLD.height / 2);
  game.camera.x = clamp(game.camera.x, marginX - 140, WORLD.width - marginX + 140);
  game.camera.y = clamp(game.camera.y, marginY - 140, WORLD.height - marginY + 140);
}

function emitExhaust(dt) {
  game.emberAcc += dt * 46;
  const ship = game.ship;
  while (game.emberAcc >= 1) {
    game.emberAcc -= 1;
    const back = ship.angle + Math.PI + (Math.random() - 0.5) * 0.55;
    const spread = (Math.random() - 0.5) * 26;
    const px = ship.x + Math.cos(ship.angle + Math.PI / 2) * spread - Math.cos(ship.angle) * 18;
    const py = ship.y + Math.sin(ship.angle + Math.PI / 2) * spread - Math.sin(ship.angle) * 18;
    game.particles.push({
      x: px,
      y: py,
      vx: Math.cos(back) * (40 + Math.random() * 70) + ship.vx * 0.25,
      vy: Math.sin(back) * (40 + Math.random() * 70) + ship.vy * 0.25,
      life: 0.55 + Math.random() * 0.4,
      maxLife: 0.95,
      size: 2.4 + Math.random() * 2.6,
      color: Math.random() < 0.35 ? '180,240,255' : '255,176,96',
      alpha: 0.55,
    });
  }
  if (game.particles.length > 320) game.particles.splice(0, game.particles.length - 320);
}

function addBurst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 20 + Math.random() * 90;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 0.7 + Math.random() * 0.8,
      maxLife: 1.5,
      size: 1.4 + Math.random() * 2,
      color,
      alpha: 0.75,
    });
  }
}

function addPulse(x, y, r0, r1, color, dur) {
  game.pulses.push({ x, y, r0, r1, color, dur, t: 0 });
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 1.8;
    p.vy *= 1 - dt * 1.8;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function updatePrompt() {
  if (game.state !== 'play' || !game.world) {
    ui.prompt.classList.remove('show');
    return;
  }
  let html = '';
  if (game.scan) {
    html = `SCANNING <b>${escapeHtml(game.scan.site.name.toUpperCase())}</b> — HOLD POSITION`;
  } else if (beaconDistance() < TUNING.beaconRange + game.world.beacon.radius) {
    html = game.ship.charts >= TUNING.chartCount
      ? '<span class="key">E</span> TRANSMIT SIX CHARTS TO THE FAR BEACON'
      : `${game.ship.charts} / ${TUNING.chartCount} CHARTS — THE BEACON WILL NOT ANSWER YET`;
  } else if (game.near) {
    html = game.near.scanned
      ? `<b>${escapeHtml(game.near.name.toUpperCase())}</b> — ALREADY CHARTED`
      : `<span class="key">E</span> SCAN <b>${escapeHtml(game.near.name.toUpperCase())}</b> · ${game.near.label}`;
  }
  if (html) {
    ui.prompt.innerHTML = html;
    ui.prompt.classList.add('show');
  } else {
    ui.prompt.classList.remove('show');
  }
}

let lastHud = {};
function updateHud(force) {
  const ship = game.ship;
  if (!ship) return;
  const fuel = Math.round(ship.fuel);
  const cargo = Math.round(ship.cargo);
  const charts = ship.charts;
  if (force || lastHud.fuel !== fuel) {
    ui.fuel.textContent = String(fuel);
    ui.fuelBar.style.width = `${clamp(ship.fuel / TUNING.fuelMax, 0, 1) * 100}%`;
    ui.fuel.classList.toggle('low', fuel <= 22);
    lastHud.fuel = fuel;
  }
  if (force || lastHud.cargo !== cargo) {
    ui.cargo.textContent = String(cargo);
    ui.footCargo.textContent = String(cargo);
    lastHud.cargo = cargo;
  }
  if (force || lastHud.charts !== charts) {
    ui.charts.textContent = String(charts);
    ui.footCharts.textContent = String(charts);
    lastHud.charts = charts;
  }
  if (force) {
    const known = game.world.sites.filter((s) => s.revealed).length;
    const total = game.world.sites.length + 1;
    ui.scope.textContent = `${known} CHARTED · ${total} ON SCOPE · ${sectorLabel(ship.x, ship.y)}`;
    ui.footBeacon.textContent = game.world.beacon.active ? 'BEACON AWAKE' : 'BEACON DARK';
  }
}

function renderLog() {
  ui.logList.replaceChildren();
  ui.logCount.textContent = `${game.log.length} ${game.log.length === 1 ? 'ENTRY' : 'ENTRIES'}`;
  ui.logEmpty.classList.toggle('hide', game.log.length > 0);
  const entries = game.log.slice().reverse().slice(0, TUNING.logLimit);
  entries.forEach((entry, i) => {
    const li = document.createElement('li');
    if (entry.chart || entry.final) li.className = 'chart';
    const idx = document.createElement('span');
    idx.className = 'idx';
    idx.textContent = String(game.log.length - i).padStart(2, '0');
    const body = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = entry.name;
    const meta = document.createElement('p');
    meta.className = 'meta';
    const bits = [entry.label];
    if (entry.salvage) bits.push(`+${entry.salvage} salvage`);
    if (entry.fuel) bits.push(`+${entry.fuel} fuel`);
    if (entry.chart) bits.push('★ chart');
    meta.textContent = bits.join(' · ');
    const lore = document.createElement('p');
    lore.className = 'lore';
    lore.textContent = entry.lore;
    body.append(title, meta, lore);
    li.append(idx, body);
    ui.logList.append(li);
  });
}

function showBanner(text, seconds) {
  setBanner(text, seconds);
}

function setBanner(text, seconds) {
  if (!text) {
    ui.banner.classList.remove('show');
    game.banner.until = 0;
    return;
  }
  ui.banner.textContent = text;
  ui.banner.classList.add('show');
  game.banner.until = game.time + seconds;
}

function formatTime(total) {
  const s = Math.max(0, Math.floor(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---- input and screens ---------------------------------------------------

function togglePause() {
  if (game.state === 'play') {
    game.prevState = 'play';
    game.state = 'paused';
    ui.pause.classList.add('show');
    audio.engine(0);
  } else if (game.state === 'paused') {
    game.state = 'play';
    ui.pause.classList.remove('show');
  }
}

function toggleMute() {
  audio.unlock();
  const muted = audio.toggleMute();
  showBanner(muted ? 'AUDIO MUTED' : 'AUDIO ON', 1.6);
}

window.addEventListener('keydown', (event) => {
  audio.unlock();
  const code = event.code;
  if (code === 'KeyM') toggleMute();
  if (code === 'KeyP' && (game.state === 'play' || game.state === 'paused')) togglePause();
  if (game.state === 'title' && (code === 'Enter' || code === 'Space')) startRun(seedFromUrl());
  if (code === 'KeyR' && game.state !== 'title') startRun(null);
  if ((game.state === 'win' || game.state === 'lose') && (code === 'Enter' || code === 'Space')) startRun(null);
});

document.getElementById('start-btn').addEventListener('click', () => {
  audio.unlock();
  startRun(seedFromUrl());
});
document.getElementById('win-btn').addEventListener('click', () => startRun(null));
document.getElementById('lose-btn').addEventListener('click', () => startRun(null));

window.addEventListener('resize', () => renderer.resize());

function seedFromUrl() {
  return Number.isFinite(seedParam) && seedParam > 0 ? seedParam : null;
}

// ---- frame ---------------------------------------------------------------

function frame(now) {
  const raw = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(0.05, raw);
  simTime += dt;

  update(dt);
  renderer.draw(game, simTime);

  game.readyFrames++;
  if (game.readyFrames > 4 && game.world) window.__ready = true;

  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- boot ----------------------------------------------------------------

function boot() {
  if (shot) {
    game.staged = true;
    applyShot(game, {
      startRun,
      hideScreens,
      renderLog,
      updateHud,
      showBanner: setBanner,
      showWin,
      showLose,
    });
    window.__ready = false;
  } else {
    startRun(seedFromUrl());
    game.state = 'title';
    game.frozen = false;
    hideScreens();
    ui.title.classList.add('show');
  }
  // A handle for headless play-tests and debugging; normal play never opens it.
  if (params.get('debug') === '1') window.__starlight = game;
  requestAnimationFrame(frame);
}

boot();
