import * as fs from 'node:fs/promises';
import * as path from 'node:path';

// Forms the tracker names differently than this project does:
// '<dex>/<tracker form slug>' -> forme slug (the part after '-o'; '' for the base form)
const FORM_ALIASES: Record<string, string> = {
    '25/alola_cap': 'alola',
    '25/hoenn_cap': 'hoenn',
    '25/kalos_cap': 'kalos',
    '25/original_cap': 'original',
    '25/partner_cap': 'partner',
    '25/sinnoh_cap': 'sinnoh',
    '25/unova_cap': 'unova',
    '25/world_cap': 'world',
    '128/paldea': 'paldea_combat',
    '666/savannah': 'savanna',
    '678/mega': 'm_mega',
    '774/red': '',
    '888/crowned_sword': 'crowned',
    '889/crowned_shield': 'crowned',
    '898/ice_rider': 'ice',
    '925/three': '',
    '978/mega': 'curly_mega',
    '1017/cornerstone_mask': 'cornerstone',
    '1017/hearthflame_mask': 'hearthflame',
    '1017/teal_mask': '',
    '1017/wellspring_mask': 'wellspring',
};

// Forms excluded for every species: alternate recolours, cutscene art and betas,
// including numbered ones ("Alternate2") and combinations like "Mega_Altcolor"
const EXCLUDED_FORMS = /(^|_)(altcolor|alternate|cutscene|beta)\d*$/;

// Forms excluded per species, because the same form name might be used on others
// (e.g. "primal" is used by Dialga in PMD): '<dex>/<tracker form slug>'
const EXCLUDED_SPECIES_FORMS = new Set([
    '24/circular',
    '40/mama',
    '115/baby',
    '115/mega_baby',
    '150/shadow',
    '150/shadow_mega_x',
    '249/shadow',
    '352/purple',
    '412/no_cloak',
    '479/dex',
    '479/drone',
    '479/phone',
    '479/rotomi',
    '483/primal',
    '493/question_mark',
    '679/unsheathed',
    '718/cell',
    '718/core',
    '806/temp',
    '840/no_apple',
    '870/brass',
    '870/trooper',
    '924/pants',
    '924/shirt',
    '925/baby',
    '1007/limited',
    '1008/low_power',
]);

// Alcremie's forms are a cream and a decoration, which this project names as two separate parts:
// "-o<cream>" and "-d<decoration>", leaving out the base cream (Vanilla Cream) and the base
// decoration (Strawberry). The tracker names them "<Cream>_<Decoration>_Sweet", leaving out the
// cream for Vanilla Cream: Berry_Sweet -> -dberry, Ruby_Cream_Strawberry_Sweet -> -oruby_cream,
// Caramel_Swirl_Berry_Sweet -> -ocaramel_swirl-dberry.
const ALCREMIE = 869;
function parseAlcremie(formSlug: string) {
    let m = /^(?:(.+?)_)?(strawberry|berry|clover|flower|love|ribbon|star)_sweet$/.exec(formSlug);
    if (!m) {
        return undefined;
    }
    let cream = m[1] === 'vanilla_cream' ? '' : m[1] ?? '';
    let decoration = m[2] === 'strawberry' ? '' : m[2]!;
    return {cream, decoration};
}

// tracker.json: every node has a name and a portrait_complete phase
// (0 = no portrait, 1 = exists, 2 = fully featured)
interface TrackerNode {
    name?: string;
    portrait_complete?: number;
    subgroups?: Record<string, TrackerNode>;
}
export type Tracker = Record<string, TrackerNode>;

export interface Candidate {
    // File name without extension, e.g. "sabomasnow-f-s"
    name: string;
    // Path of the sprite in SpriteCollab, e.g. "portrait/0001/Normal.png"
    source: string;
    phase: number;
    female: boolean;
    shiny: boolean;
    // Names (without the shiny suffix) this project may already know the sprite by
    stems: string[];
    // For "-o<form>" sprites: underscore-less stem that a longer existing name may extend
    prefix: string | undefined;
}

function slug(s: string) {
    return s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['\u2019.%]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

function noUnderscore(s: string) {
    return s.replace(/_/g, '');
}

// Tracker layout. Every form node holds its own regular sprite, except the base form ("0000"),
// whose regular sprite is the species node itself:
//
//   <dex>                       base, regular           portrait/<dex>/Normal.png
//   <dex>/0000/0000/0002        base, regular female
//   <dex>/0000/0001             base, shiny
//   <dex>/0000/0001/0002        base, shiny female
//   <dex>/<form>                form, regular           portrait/<dex>/<form>/Normal.png
//   <dex>/<form>/0000/0002      form, regular female
//   <dex>/<form>/0001           form, shiny
//   <dex>/<form>/0001/0002      form, shiny female
//
// Names follow the tracker's own names: Venusaur / Mega -> svenusaur-omega,
// Abomasnow female -> sabomasnow-f, Charizard Gigantamax -> scharizard-g,
// Urshifu Rapid_Strike_Gigantamax -> surshifu-orapid_strike-g, and shinies get "-s" suffixed
export function collectCandidates(tracker: Tracker) {
    let candidates: Candidate[] = [];

    for (let [dexKey, species] of Object.entries(tracker)) {
        let dex = parseInt(dexKey, 10);
        if (!(dex > 0) || !species.name) {
            continue;
        }
        let base = 's' + slug(species.name);

        for (let [formKey, form] of Object.entries(species.subgroups ?? {})) {
            let isBase = formKey === '0000';
            let formName = form.name ?? '';
            let gmax = formName.endsWith('Gigantamax');
            // For Gigantamax forms the slug is the forme before it: Rapid_Strike_Gigantamax -> rapid_strike
            let formSlug = isBase ? '' : slug(gmax ? formName.slice(0, -'Gigantamax'.length) : formName);
            let decoration = '';
            if (dex === ALCREMIE && !isBase && !gmax) {
                let parsed = parseAlcremie(formSlug);
                if (parsed) {
                    formSlug = parsed.cream;
                    decoration = parsed.decoration;
                }
            }
            if (!isBase && !gmax && !formSlug && !decoration) {
                continue; // nameless form
            }
            if (!gmax && (EXCLUDED_FORMS.test(formSlug) || EXCLUDED_SPECIES_FORMS.has(`${dex}/${formSlug}`))) {
                continue;
            }

            let add = (node: TrackerNode | undefined, source: string, shiny: boolean, female: boolean) => {
                if (!node) {
                    return;
                }
                let stemFor = (forme: string) =>
                    base + (forme ? '-o' + forme : '') + (decoration ? '-d' + decoration : '') +
                    (female ? '-f' : '') + (gmax ? '-g' : '');
                let stems = [stemFor(formSlug)];
                let alias = gmax ? undefined : FORM_ALIASES[`${dex}/${formSlug}`];
                if (alias !== undefined) {
                    stems.push(stemFor(alias));
                }
                if (female && !formSlug && !decoration && !gmax) {
                    stems.push(base + '-of'); // Meowstic, Indeedee...
                }
                candidates.push({
                    name: stems[0] + (shiny ? '-s' : ''),
                    source,
                    phase: node.portrait_complete ?? 0,
                    female,
                    shiny,
                    stems,
                    prefix: !gmax && formSlug && dex !== ALCREMIE ? noUnderscore(base + '-o' + formSlug) : undefined,
                });
            };

            let shiny = form.subgroups?.['0001'];
            if (shiny?.name !== 'Shiny') {
                shiny = undefined;
            }
            let dir = `portrait/${dexKey}/${formKey}`;
            add(isBase ? species : form, `${isBase ? `portrait/${dexKey}` : dir}/Normal.png`, false, false);
            add(form.subgroups?.['0000']?.subgroups?.['0002'], `${dir}/0000/0002/Normal.png`, false, true);
            add(shiny, `${dir}/0001/Normal.png`, true, false);
            add(shiny?.subgroups?.['0002'], `${dir}/0001/0002/Normal.png`, true, true);
        }
    }

    return candidates;
}

// The sprites already in the project: every .png under a directory, by file name.
// Names ending in "-s" are the shinies ("-" never appears inside a form slug).
export class ExistingSprites {
    regular = new Set<string>();
    shiny = new Set<string>();

    static async scan(dir: string) {
        let existing = new ExistingSprites();
        for (let entry of await fs.readdir(dir, {recursive: true})) {
            if (entry.endsWith('.png')) {
                let name = path.basename(entry, '.png');
                if (name.endsWith('-s')) {
                    existing.shiny.add(name.slice(0, -2));
                } else {
                    existing.regular.add(name);
                }
            }
        }
        return existing;
    }

    // Is this sprite already in the project under any name it could have? A tracker name matches
    // exactly, via its alias, ignoring underscores, or as a unique existing name that extends the
    // form name (blue -> blue_striped).
    has(c: Candidate) {
        let names = c.shiny ? this.shiny : this.regular;

        if (c.stems.some(stem => names.has(stem))) {
            return true;
        }
        if (c.stems.some(stem => [...names].filter(n => noUnderscore(n) === noUnderscore(stem)).length === 1)) {
            return true;
        }
        let prefix = c.prefix;
        return prefix !== undefined && [...names].filter(n => {
            if (n.endsWith('-f') !== c.female) {
                return false;
            }
            let rest = noUnderscore(c.female ? n.slice(0, -2) : n);
            // Anything left over containing "-" is a different kind of sprite
            return rest.startsWith(prefix) && !rest.slice(prefix.length).includes('-');
        }).length === 1;
    }
}
