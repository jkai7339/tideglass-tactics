// Tideglass Tactics — hand-in program (Node 22, standard library only).
// The playable game is the static site under game/ (open game/index.html
// in a desktop browser; no network, no build step). This program copies
// game/ and screenshots/ into /output — or $MAKEFUN_OUTPUT_DIR outside
// the grader — and writes dossier.json with the kit's vendored
// buildDossier, byte for byte as the gate rebuilds it. Output is
// deterministic: same repository in, same bytes out, every run.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// This bounty's scorer caps: 3–4 screenshots of at most 256 KiB, a game
// tree of at most 993 entries / 48 MiB, paths up to 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('tideglass-tactics: game/, screenshots/ and dossier.json written to', out);
