import { existsSync, readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const ADDRESS = 'https://hamproductions.github.io/mixdex/';
const page = readFileSync('dist/index.html', 'utf8');
const rhythms = Object.keys(JSON.parse(readFileSync('src/data/rhythm.json', 'utf8')));
const voices = new Set(readdirSync('dist/voices'));

for (const [, path] of page.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) assert(existsSync(`dist/${path}`), `${path} is missing`);
for (const [, url] of page.matchAll(/"(https:\/\/hamproductions\.github\.io[^"]*)"/g)) assert(url.startsWith(ADDRESS), `${url} is another address`);
for (const slug of rhythms) for (const speed of [50, 75, 100]) assert(voices.has(`${slug}-${speed}.m4a`), `${slug}-${speed}.m4a is missing`);
for (const file of ['sw.js', 'og.png', 'icon.svg', 'apple-touch-icon.png', 'licenses.txt']) assert(existsSync(`dist/${file}`), `${file} is missing`);
console.log(`${rhythms.length} rhythms, ${voices.size} voice files, every address right`);
