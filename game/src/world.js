// Procedural star map: planets, derelict stations, asteroid fields, comets and the
// Far Beacon, plus their names, salvage yields and field notes. Deterministic per seed.

import { WORLD, START, TUNING, PLANET_KINDS, STATION_NAMES, FIELD_NAMES, COMET_NAMES } from './config.js';
import { makeRng, range, intRange, pick, shuffle, clamp } from './random.js';

const NAME_HEAD = ['Vey', 'Kes', 'Or', 'Tal', 'Nim', 'Zar', 'Hal', 'Cor', 'Ith', 'Syl', 'Bran', 'Osk', 'Vela', 'Ryn', 'Mora', 'Cyx', 'Abe', 'Lyr', 'Pyr', 'Thal', 'Ner', 'Quill', 'Vos', 'Ulm', 'Ser'];
const NAME_TAIL = ['ra', 'dun', 'tir', 'mek', 'ova', 'is', 'un', 'eth', 'ar', 'os', 'ia', 'en', 'ul', 'ax', 'een', 'or', 'ai', 'em'];
const NAME_TAG = ['Minor', 'Major', 'Prime', 'Reach', 'Hollow', 'Drift', 'Deep', 'Verge', 'Rest', 'Spur', 'Gate', 'Rise', 'Wake', 'Fall'];

const PLANET_KIND_KEYS = Object.keys(PLANET_KINDS);

function worldName(rng, used) {
  for (let tries = 0; tries < 40; tries++) {
    const name = `${pick(rng, NAME_HEAD)}${pick(rng, NAME_TAIL)}${rng() < 0.3 ? ' ' + pick(rng, NAME_TAG) : ''}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Anon-${Math.floor(rng() * 899 + 100)}`;
  used.add(fallback);
  return fallback;
}

function scatter(rng, count, minGap, avoid) {
  const points = [];
  let guard = 0;
  while (points.length < count && guard < 4000) {
    guard++;
    const x = range(rng, 320, WORLD.width - 320);
    const y = range(rng, 300, WORLD.height - 300);
    if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < avoid.r) continue;
    let ok = true;
    for (const p of points) {
      if (Math.hypot(x - p.x, y - p.y) < minGap) {
        ok = false;
        break;
      }
    }
    if (ok) points.push({ x, y });
  }
  return points;
}

function makeSite(rng, x, y, type, nameOverride) {
  const id = `site-${Math.round(x)}-${Math.round(y)}-${Math.floor(rng() * 9999)}`;
  if (type === 'planet') {
    const kind = pick(rng, PLANET_KIND_KEYS);
    const radius = intRange(rng, 54, 96);
    return {
      id, type, x, y, radius,
      name: nameOverride || worldName(rng, new Set()),
      kind,
      label: PLANET_KINDS[kind].label,
      fuel: intRange(rng, 8, 22),
      salvage: intRange(rng, 34, 92),
      chart: false, scanned: false, revealed: false,
      ringed: rng() < 0.4,
      tilt: range(rng, -0.5, 0.5),
      spin: range(rng, 0.02, 0.07) * (rng() < 0.5 ? -1 : 1),
      lore: pick(rng, PLANET_KINDS[kind].lore),
      seed: Math.floor(rng() * 1e9),
    };
  }
  if (type === 'station') {
    return {
      id, type, x, y, radius: intRange(rng, 46, 60),
      name: nameOverride || `Derelict: ${pick(rng, STATION_NAMES)}`,
      kind: 'station',
      label: 'DERELICT STATION',
      fuel: intRange(rng, 10, 20),
      salvage: intRange(rng, 96, 168),
      chart: false, scanned: false, revealed: false,
      spin: range(rng, 0.05, 0.16) * (rng() < 0.5 ? -1 : 1),
      broken: rng() < 0.5,
      lore: pick(rng, [
        'Hull open in four places, reactor cold. The wardroom table is still set for six.',
        'The docking clamps accept your ship and charge a fee nobody has collected in ninety years.',
        'A greeting loop plays on the emergency band. It does not know that its crew is gone.',
        'Cargo spines are intact. Somebody cut the manifest loose and left the rest of the station to turn.',
      ]),
      seed: Math.floor(rng() * 1e9),
    };
  }
  if (type === 'field') {
    return {
      id, type, x, y, radius: intRange(rng, 80, 108),
      name: nameOverride || pick(rng, FIELD_NAMES),
      kind: 'field',
      label: 'ASTEROID FIELD',
      fuel: intRange(rng, 14, 24),
      salvage: intRange(rng, 54, 108),
      chart: false, scanned: false, revealed: false,
      spin: range(rng, 0.01, 0.04),
      lore: pick(rng, [
        'Iron-rich rubble turning end over end. Your clamps find a seam worth cutting.',
        'A shattered moon, sorted by size. The big pieces still carry mining scars from the line.',
        'Metal glints in the dust: somebody buried a cargo pod here and never filed the claim.',
      ]),
      seed: Math.floor(rng() * 1e9),
    };
  }
  return {
    id, type: 'comet', x, y, radius: intRange(rng, 34, 48),
    name: nameOverride || `Comet ${pick(rng, COMET_NAMES)}`,
    kind: 'comet',
    label: 'ICY COMET',
    fuel: intRange(rng, 24, 38),
    salvage: intRange(rng, 26, 58),
    chart: false, scanned: false, revealed: false,
    spin: range(rng, 0.1, 0.24),
    tail: range(rng, 0.6, 1.2),
    lore: pick(rng, [
      'Rime and ammonia. The tail drinks your scanner beam and hisses back at you.',
      'A dirty snowball on a long loop. Crack it open and the tanks fill faster than the drill likes.',
      'Comet ice is the only honest fuel in the Verge, the old line crews said. Everything else is somebody else\'s.',
    ]),
    seed: Math.floor(rng() * 1e9),
  };
}

export function generateWorld(seedNumber) {
  const rng = makeRng(seedNumber);
  const used = new Set(STATION_NAMES.concat(FIELD_NAMES, COMET_NAMES));
  const sites = [];

  // Neighbourhood first, so a fresh expedition always starts with somewhere to fly.
  for (let i = 0; i < 3; i++) {
    const angle = -0.35 + i * 1.85;
    const dist = 520 + i * 260;
    const x = clamp(START.x + Math.cos(angle) * dist, 280, WORLD.width - 280);
    const y = clamp(START.y + Math.sin(angle) * dist, 260, WORLD.height - 260);
    let clash = false;
    for (const s of sites) if (Math.hypot(s.x - x, s.y - y) < 430) clash = true;
    if (!clash) sites.push(makeSite(rng, x, y, ['planet', 'field', 'station'][i]));
  }

  const spots = scatter(rng, 22, 530, { x: START.x, y: START.y, r: 330 });
  const types = [
    'planet', 'planet', 'planet', 'station', 'planet', 'field', 'station', 'comet', 'planet',
    'station', 'field', 'planet', 'comet', 'station', 'field', 'planet', 'station', 'planet',
    'field', 'comet', 'planet', 'station',
  ];
  spots.forEach((spot, i) => sites.push(makeSite(rng, spot.x, spot.y, types[i] ?? 'planet')));

  // Unique display names across the whole map, whatever the site type.
  const fieldNames = shuffle(rng, FIELD_NAMES);
  const cometNames = shuffle(rng, COMET_NAMES);
  const stationNames = shuffle(rng, STATION_NAMES);
  let fieldCount = 0;
  let cometCount = 0;
  let stationCount = 0;
  for (const s of sites) {
    if (s.type === 'planet') {
      s.name = worldName(rng, used);
    } else if (s.type === 'field') {
      s.name = fieldNames[fieldCount++ % fieldNames.length];
    } else if (s.type === 'comet') {
      s.name = `Comet ${cometNames[cometCount++ % cometNames.length]}`;
    } else if (s.type === 'station') {
      s.name = `Derelict: ${stationNames[stationCount++ % stationNames.length]}`;
    }
  }

  // Six star charts, one per rough slice of the map, so the hunt crosses the whole Verge.
  const candidates = shuffle(rng, sites.filter((s) => Math.hypot(s.x - START.x, s.y - START.y) > 900));
  const slices = [[], [], [], [], [], []];
  for (const s of candidates) slices[Math.min(5, Math.floor((s.x / WORLD.width) * 6))].push(s);
  const chartSites = [];
  for (const slice of slices) {
    if (slice.length > 0 && chartSites.length < TUNING.chartCount) chartSites.push(slice[0]);
  }
  for (const s of candidates) {
    if (chartSites.length >= TUNING.chartCount) break;
    if (!chartSites.includes(s)) chartSites.push(s);
  }
  for (const s of chartSites) s.chart = true;

  const beacon = {
    id: 'far-beacon',
    type: 'beacon',
    x: WORLD.width - 430,
    y: 440,
    radius: 62,
    name: 'The Far Beacon',
    label: 'FAR BEACON',
    lore: 'A spire of black glass with six empty sockets. It has been waiting a very long time.',
    scanned: false,
    revealed: false,
    chart: false,
    fuel: 0,
    salvage: 0,
    active: false,
  };

  // The two sites nearest the far side quietly refuel you for the last leg.
  const farSide = sites.filter((s) => s.x > WORLD.width * 0.6).sort((a, b) => b.y - a.y);
  if (farSide[0]) farSide[0].fuel = Math.max(farSide[0].fuel, 34);

  const nebulas = [];
  const nebulaColors = ['rgba(64,120,180,0.30)', 'rgba(120,70,170,0.26)', 'rgba(30,140,140,0.24)', 'rgba(180,90,80,0.18)'];
  for (let i = 0; i < 9; i++) {
    nebulas.push({
      x: range(rng, 200, WORLD.width - 200),
      y: range(rng, 200, WORLD.height - 200),
      r: range(rng, 500, 1250),
      color: pick(rng, nebulaColors),
    });
  }

  const starLayers = [];
  const layerDefs = [
    { count: 190, p: 0.16, size: 1.1, alpha: 0.55 },
    { count: 120, p: 0.32, size: 1.6, alpha: 0.7 },
    { count: 70, p: 0.55, size: 2.2, alpha: 0.95 },
  ];
  for (const def of layerDefs) {
    const stars = [];
    for (let i = 0; i < def.count; i++) {
      stars.push({
        x: rng() * 1400,
        y: rng() * 900,
        s: def.size * range(rng, 0.6, 1.6),
        a: def.alpha * range(rng, 0.5, 1),
        tw: range(rng, 0, Math.PI * 2),
        warm: rng() < 0.18,
      });
    }
    starLayers.push({ ...def, stars });
  }

  return { sites, beacon, nebulas, starLayers, seed: seedNumber, start: { ...START } };
}

/** Nearby contacts come onto the scope when a site is charted; distance still matters. */
export function revealNearby(world, origin, radius) {
  const revealed = [];
  for (const s of world.sites) {
    if (s.revealed) continue;
    if (Math.hypot(s.x - origin.x, s.y - origin.y) <= radius) {
      s.revealed = true;
      revealed.push(s);
    }
  }
  return revealed;
}

export function distanceTo(ship, site) {
  return Math.hypot(ship.x - site.x, ship.y - site.y);
}

export function scanRange(site) {
  return site.radius + TUNING.scanRangePad;
}

/** A plain log record for a charted site, shared by the game and the staged screenshots. */
export function logEntryFor(site) {
  return {
    name: site.name,
    label: site.label,
    lore: site.lore,
    salvage: Math.round(site.salvage),
    fuel: Math.round(site.fuel),
    chart: Boolean(site.chart),
    type: site.type,
  };
}

export function sectorLabel(x, y) {
  const col = 'ABCDE'[clamp(Math.floor((x / WORLD.width) * 5), 0, 4)];
  const row = clamp(Math.floor((y / WORLD.height) * 4) + 1, 1, 4);
  return `SECTOR ${col}${row}`;
}
