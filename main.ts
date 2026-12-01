// Emberfall's hand-in: copy game/ and screenshots/ from beside this file to
// the output directory and write dossier.json there with the kit's vendored
// library, exactly as the gate rebuilds it. The run is deterministic — the
// same files in, the same bytes out — and it never removes the output
// directory itself, only the game/ and screenshots/ trees inside it, so a
// stale-filled output folder is cleaned the same way an empty one is filled.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: at most 4 screenshots of 256 KiB, at most 993
// files and 48 MiB under game/, every game path within 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
// A path this program owns as a directory may exist as a plain file instead
// (a stale hand-in, a misplaced copy): remove the file and make the directory,
// so the clear-and-copy below never throws on it. The output folder itself
// is never removed — only a file sitting where game/ or screenshots/ must go.
function ensureDir(dir: string): void {
  try {
    if (existsSync(dir) && !lstatSync(dir).isDirectory()) rmSync(dir, { force: true });
  } catch {
    // Cannot inspect or remove it: mkdir below will surface the real error.
  }
  mkdirSync(dir, { recursive: true });
}
ensureDir(join(out, 'game'));
ensureDir(join(out, 'screenshots'));
// Clear only the contents of the trees this program owns, inside the output
// folder, so a run over stale files hands in exactly the current game and
// screenshots. A stale entry this user cannot remove (another owner's file)
// is left alone: the copy below overwrites every name the game ships, and
// the real grader starts from an empty output folder, so leftovers never
// decide the run. The output folder itself is never removed.
function clearContents(dir: string): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return; // Cannot even list it (another owner's tree): the copy below
    // still overwrites every name the game ships.
  }
  for (const entry of entries) {
    try {
      rmSync(join(dir, entry), { recursive: true, force: true });
    } catch {
      // Leave it; the copy below still overwrites the names it ships.
    }
  }
}
clearContents(join(out, 'game'));
clearContents(join(out, 'screenshots'));
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(describeOutput(out));
  process.exitCode = 1;
}

// A short local summary of what the output holds, for the stderr a refused
// run prints: which screenshots are there and how big, whether game/ and its
// index.html are in place.
function describeOutput(dir: string): string {
  const lines: string[] = [];
  const gameDir = join(dir, 'game');
  lines.push(`  game/: ${existsSync(join(gameDir, 'index.html')) ? 'index.html present' : 'index.html MISSING'}`);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    lines.push('  screenshots/: MISSING');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    lines.push(`  screenshots/: ${shots.length === 0 ? 'empty' : shots.map((n) => `${n} (${lstatSync(join(shotsDir, n)).size} bytes)`).join(', ')}`);
  }
  return lines.join('\n');
}
