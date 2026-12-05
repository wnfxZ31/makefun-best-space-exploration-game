// Tuning and palette for Starlight Salvage. Everything the game balances lives here,
// so the sim, the HUD and the staged screenshots all read the same numbers.

export const WORLD = { width: 5600, height: 3800 };

export const START = { x: 780, y: 2260, fuel: 100, cargo: 0 };

export const TUNING = {
  turnRate: 2.35,            // radians per second
  thrustAccel: 172,          // px per second squared
  retroAccel: 96,
  drag: 0.42,                // exponential velocity damping per second
  maxSpeed: 300,
  fuelPerSecond: 2.45,       // burn at full thrust
  retroFuelPerSecond: 3.1,
  scanFuel: 2,               // a scan draws from the same cells
  scanSeconds: 1.15,
  scanRangePad: 95,          // how close to a site you must be, past its own radius
  beaconRange: 165,
  fuelMax: 100,
  strandedDelay: 3.5,
  revealRadius: 1350,
  chartCount: 6,
  logLimit: 9,
};

export const PALETTE = {
  space: '#040810',
  deep: '#070d1a',
  cyan: '#74f3e2',
  amber: '#ffcb72',
  gold: '#ffd98a',
  dim: '#7b8fa6',
  text: '#cddbe7',
  danger: '#ff8a6a',
};

// One palette and silhouette per planet class; kept in config so the map generator and
// the renderer never disagree about what a "verdant" world looks like.
export const PLANET_KINDS = {
  verdant: {
    label: 'VERDANT WORLD',
    body: ['#2f8f7f', '#1d5d58', '#0b2a33'],
    rim: '#8bffe0',
    haze: 'rgba(116,243,226,0.20)',
    lore: [
      'Thin oxygen haze and a green sea. Something big moved under the shelf and did not surface again.',
      'Canopy to the horizon. The survey line planted a flag here and never came back for it.',
      'Warm shallows, cold poles, no signals. Your boots would sink a metre before they found rock.',
    ],
  },
  rust: {
    label: 'RUST WORLD',
    body: ['#c1703f', '#8a3c26', '#37161a'],
    rim: '#ffb27d',
    haze: 'rgba(255,138,90,0.18)',
    lore: [
      'Iron dust in every crevice. Your magnets pull flecks of a hull that fell here before the line was chartered.',
      'A canyon system bleached the colour of old blood. The wind carries grit that bites the visor.',
      'Dry basins and shattered plate. Salvage crews call these worlds the boneyard for a reason.',
    ],
  },
  ice: {
    label: 'ICE WORLD',
    body: ['#9fd8ef', '#4a7fa8', '#132a44'],
    rim: '#e2fbff',
    haze: 'rgba(180,230,255,0.22)',
    lore: [
      'A crust of blue ice over black water. The drill bites clean and the tanks drink their fill.',
      'Cracks glow from below. Your scanner reads a frozen sea, a hundred kilometres of it, and nothing alive.',
      'Wind-polished ice fans out like glass. Fuel here is cheap if you can stand the cold.',
    ],
  },
  violet: {
    label: 'GAS GIANT',
    body: ['#8f6ed6', '#5a3f96', '#1c1236'],
    rim: '#d9c4ff',
    haze: 'rgba(180,150,255,0.20)',
    lore: [
      'Banded storms the size of continents. A dead relay tumbles in the upper cloud deck, still whispering.',
      'No floor to land on, only pressure. Your scoop skims the bands and comes up full of volatiles.',
      'A violet eye turns slowly toward you. The line logged it as a storm; the line was wrong.',
    ],
  },
  cinder: {
    label: 'CINDER WORLD',
    body: ['#4b4a55', '#2b2a35', '#0d0d15'],
    rim: '#ff9b62',
    haze: 'rgba(255,140,80,0.16)',
    lore: [
      'Lava seams stitch the dark together. An old mining rig stands in the ash, its lights still warm.',
      'Nothing grows here. The ore is rich, the air is not, and the horizon is on fire.',
      'Your shadow is the only soft thing on the whole surface. The hull ticks as it cools.',
    ],
  },
};

export const STATION_NAMES = [
  'Halcyon Spur', 'Mercy Relay', 'Vesper Yard', 'Cold Anchor', 'Lark s Rest',
  'Ninth Ledger', 'Grey Harbour', 'Tessellate', 'Quiet Verge', 'Sable Exchange',
];

export const FIELD_NAMES = ['Kettle Belt', 'Widow Rubble', 'Hollow Drift', 'Ash Shoal', 'Long Scatter'];

export const COMET_NAMES = ['Ilex Tail', 'Pale Needle', 'Rime Lantern', 'Slow Coil', 'Salt Wake'];
