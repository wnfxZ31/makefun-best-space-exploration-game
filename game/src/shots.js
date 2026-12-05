// Staged states for the four screenshots: ?shot=title|play|explore|win.
// Each preset builds the same seeded map, then composes a scene deterministically so a
// headless browser can capture a clean, readable frame. No param means normal play.

import { TUNING } from './config.js';
import { logEntryFor } from './world.js';

const SHOT_SEED = 90210;

export function applyShot(game, api) {
  const kind = new URLSearchParams(window.location.search).get('shot') || 'play';
  api.startRun(SHOT_SEED);
  game.frozen = true;
  game.scan = null;
  game.marker = null;
  game.elapsed = 0;
  api.showBanner('', 0);
  api.hideScreens();
  document.body.dataset.shot = kind;

  const world = game.world;
  const ship = game.ship;
  const planets = world.sites.filter((s) => s.type === 'planet');
  const stations = world.sites.filter((s) => s.type === 'station');
  const heroPlanet = chooseHero(planets);
  const heroStation = chooseHero(stations);

  if (kind === 'title') {
    const hero = heroPlanet;
    frameCamera(game, hero, 806, 286, 1.08);
    placeShip(ship, hero.x + 62, hero.y + 196);
    stageLog(game, api, hero, 3, 1);
    ship.fuel = 86;
    ship.cargo = 214;
    ship.charts = 1;
    world.beacon.active = false;
    game.state = 'title';
    document.getElementById('title-screen').classList.add('show');
    api.updateHud(true);
    return;
  }

  if (kind === 'play') {
    const hero = heroPlanet;
    frameCamera(game, hero, 404, 246, 1.16);
    placeShip(ship, hero.x + 172, hero.y + 208);
    stageLog(game, api, hero, 5, 2);
    game.marker = pickTarget(world, hero, 650, 1600);
    ship.fuel = 63;
    ship.cargo = 468;
    ship.charts = 2;
    world.beacon.active = false;
    game.near = hero;
    game.state = 'play';
    api.updateHud(true);
    return;
  }

  if (kind === 'explore') {
    const hero = heroStation;
    frameCamera(game, hero, 700, 372, 1.2);
    placeShip(ship, hero.x - 140, hero.y + 46);
    stageLog(game, api, hero, 7, 4);
    game.scan = { site: hero, t: TUNING.scanSeconds * 0.62, dur: TUNING.scanSeconds };
    game.near = hero;
    ship.fuel = 41;
    ship.cargo = 812;
    ship.charts = 4;
    game.state = 'play';
    api.updateHud(true);
    return;
  }

  if (kind === 'win') {
    const beacon = world.beacon;
    stageLog(game, api, heroPlanet, 8, 5);
    game.log.push({
      name: 'Far Beacon coordinates',
      label: 'STAR CHART',
      lore: 'All six charts align. The beacon at the eastern edge of the Verge is transmitting a docking lattice.',
      chart: true,
      final: true,
      salvage: 0,
      fuel: 0,
    });
    frameCamera(game, beacon, 812, 300, 1.06);
    placeShip(ship, beacon.x - 190, beacon.y + 196);
    for (const s of world.sites) s.revealed = true;
    ship.fuel = 28;
    ship.cargo = 1187;
    ship.charts = TUNING.chartCount;
    beacon.active = true;
    game.elapsed = 742;
    game.state = 'play';
    api.renderLog();
    api.updateHud(true);
    api.showWin();
    return;
  }

  // Unknown shot name: fall back to a playable staged scene rather than a blank frame.
  const hero = heroPlanet;
  frameCamera(game, hero, 404, 246, 1.16);
  placeShip(ship, hero.x + 172, hero.y + 208);
  stageLog(game, api, hero, 4, 2);
  game.state = 'play';
  api.updateHud(true);
}

/** Puts `hero` at the given screen point by moving the camera, not the site. */
function frameCamera(game, hero, screenX, screenY, zoom = 1) {
  game.camera.zoom = zoom;
  game.camera.x = hero.x - (screenX - window.innerWidth / 2) / zoom;
  game.camera.y = hero.y - (screenY - window.innerHeight / 2) / zoom;
}

function placeShip(ship, x, y) {
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
  ship.thrust = 0;
}

/** Picks a site away from the map edge so the staged frame has room to breathe. */
function chooseHero(list) {
  const padded = list.filter((s) => s.x > 800 && s.x < 4800 && s.y > 620 && s.y < 3220);
  const pool = padded.length > 0 ? padded : list;
  return pool[Math.floor(pool.length / 2)];
}

function stageLog(game, api, hero, count, chartCount) {
  const world = game.world;
  const ship = game.ship;
  for (const site of world.sites) site.chart = false;
  world.beacon.active = false;

  const candidates = world.sites
    .filter((s) => s !== hero)
    .sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))
    .slice(0, Math.max(0, count));

  // Chronology reads inward: the farthest finds were logged first.
  const ordered = candidates.slice().sort((a, b) => Math.hypot(b.x - hero.x, b.y - hero.y) - Math.hypot(a.x - hero.x, a.y - hero.y));
  let charts = 0;
  for (const site of ordered) {
    site.revealed = true;
    site.scanned = true;
    if (charts < chartCount) {
      site.chart = true;
      charts++;
    }
    game.log.push(logEntryFor(site));
  }

  for (const site of world.sites) {
    if (Math.hypot(site.x - ship.x, site.y - ship.y) < 2100) site.revealed = true;
  }
  hero.revealed = true;
  api.renderLog();
}

function pickTarget(world, hero, minDist, maxDist) {
  const options = world.sites.filter((s) => {
    const d = Math.hypot(s.x - hero.x, s.y - hero.y);
    return d > minDist && d < maxDist && !s.scanned;
  });
  if (options.length === 0) return null;
  const target = options[Math.floor(options.length / 2)];
  target.revealed = true;
  return { x: target.x, y: target.y, site: target };
}
