// Kopiert die App-Oberfläche (ohne Daten) nach worker/dist. Daten bleiben öffentlich auf GitHub Pages.
import { cpSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..', 'app'), dist = join(here, 'dist');
rmSync(dist, { recursive: true, force: true }); mkdirSync(dist);
const skip = new Set(['data', 'package.json', 'node_modules']);
for (const f of readdirSync(app)) if (!skip.has(f)) cpSync(join(app, f), join(dist, f), { recursive: true });
console.log('dist:', readdirSync(dist).join(' '));
