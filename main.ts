// Ember Coast GP — the hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file into /output and
// writes /output/dossier.json through the vendored make.fun library, so the
// gate can inspect the game and the judge can read its dossier.
//
// The output mirrors the repo layout: game/ holds the playable files,
// screenshots/ holds the three renders, and dossier.json lists both.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  cpSync as copyTree,
  existsSync as exists,
  mkdirSync as makeDir,
  writeFileSync as writeFile,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const dest = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

makeDir(dest, { recursive: true });
copyTree(join(root, 'game'), join(dest, 'game'), { recursive: true });
makeDir(join(dest, 'screenshots'), { recursive: true });
if (exists(join(root, 'screenshots'))) {
  copyTree(join(root, 'screenshots'), join(dest, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files).
const limits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFile(join(dest, 'dossier.json'), buildDossier(dest, limits));
  console.log('dossier.json written to', dest);
} catch (err) {
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
