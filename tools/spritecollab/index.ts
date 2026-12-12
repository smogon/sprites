import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {parseArgs} from 'node:util';

import {ExistingSprites, collectCandidates} from './sprites.ts';
import type {Tracker} from './sprites.ts';

const RAW = 'https://raw.githubusercontent.com/PMDCollab/SpriteCollab/refs/heads/master';
const root = path.resolve(import.meta.dirname, '../..');
const outDir = path.join(root, '.cache/pmd-new');

let {values: {'dry-run': dryRun}} = parseArgs({options: {'dry-run': {type: 'boolean', short: 'n'}}});

async function get(file: string) {
    let res = await fetch(`${RAW}/${file}`);
    if (!res.ok) {
        throw new Error(`${file}: ${res.status} ${res.statusText}`);
    }
    return Buffer.from(await res.arrayBuffer());
}

// Credits: copy upstream's file verbatim

let creditsFile = path.join(root, 'spritecollab_credit_names.txt');
let credits = await get('credit_names.txt');
if ((await fs.readFile(creditsFile).catch(() => null))?.equals(credits)) {
    console.log('spritecollab_credit_names.txt: already up to date');
} else {
    if (!dryRun) {
        await fs.writeFile(creditsFile, credits);
    }
    console.log(`spritecollab_credit_names.txt: ${dryRun ? 'would update' : 'updated'}`);
}

// Sprites: dump the regular and shiny portraits that aren't in src/pmd yet

let tracker = JSON.parse((await get('tracker.json')).toString('utf8')) as Tracker;
let existing = await ExistingSprites.scan(path.join(root, 'src/pmd'));
let missing = collectCandidates(tracker).filter(c => c.phase >= 1 && !existing.has(c));

if (dryRun) {
    missing.forEach(c => console.log(c.name));
} else {
    await fs.mkdir(outDir, {recursive: true});
    for (let i = 0; i < missing.length; i += 8) {
        await Promise.all(missing.slice(i, i + 8).map(async c =>
            fs.writeFile(path.join(outDir, c.name + '.png'), await get(c.source))));
    }
}
console.log(`${dryRun ? 'Would dump' : 'Dumped'} ${missing.length} sprites to ${outDir}`);
