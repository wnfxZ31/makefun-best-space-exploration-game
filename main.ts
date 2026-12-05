// Starlight Salvage — hand-in program (Node 22, standard library only).
//
// game/ is the whole game: plain static files, index.html at its root, ES modules under
// game/src and no network request at run time. screenshots/ holds the four frames taken
// from the game itself. This program copies both beside /output (or MAKEFUN_OUTPUT_DIR)
// and writes dossier.json with the kit's buildDossier, so the judge reads exactly the
// files that shipped.
//
//   node serve.ts                         # play locally at http://localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The gate's own limits: 160 KiB of source text, up to four screenshots of 256 KiB each,
// 993 entries and 48 MiB of game files. Refusing here matches what the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  console.log(`main.ts: wrote ${join(outputDir, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: buildDossier refused this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
