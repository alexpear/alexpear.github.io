// Fetches every named moon of a body on the map from JPL Horizons, and writes
// them to src/orbital/moonData.ts - checked in, so the map never waits on
// (or depends on) Horizons at runtime.
//
//     npm run fetchmoons
//
// Which moons: every satellite in Horizons' body list that has a proper name
// (not just a designation like S/2003 J 2), whose parent is on the map -
// minus the ones hand-entered in thing.ts (HAND_ENTERED below), plus the
// named moons Horizons doesn't carry, typed in by hand (MANUAL_MOONS below).
// Rerunning it picks up any moon named since.
//
// Each moon's orbit is its osculating elements at EPOCH_JD, relative to its
// parent, in the ecliptic-of-J2000 frame - the same as the hand-entered moons
// in thing.ts (see the comment above Io there), so rerun this whenever
// SIMPLE_ORBIT_EPOCH moves. Most of these moons are small, distant,
// irregular ones on eccentric, steeply inclined orbits that the Sun pulls
// around, so a fixed ellipse drifts from the truth within months of
// EPOCH_JD: good enough to show where they roam, not where they are.
//
// Size and mass, from the same Horizons lookup:
// - diameter: twice Horizons' listed mean radius where it has one;
//   otherwise estimated from the moon's absolute magnitude, assuming an
//   albedo of ASSUMED_ALBEDO (marked diameterEstimated).
// - mass: GM / G, only where Horizons lists a single GM value.
// Except for moons of minor planets, whose Horizons header describes the
// system rather than the moon - see MINOR_PLANET_MOON_DATA.
//
// Wikipedia article titles are looked up too (see wikipediaTitles()), since
// most moons share a name with something else.
//
// Some parents (eg Patroclus, Kleopatra) come from smallBodyData.ts, so run
// npm run fetchsmallbodies too if the map doesn't have them yet.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    fetchElements,
    fetchWithRetries,
    horizons,
    mass,
    round,
} from './horizons.mjs';

const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
const OUTPUT = join(
    dirname(fileURLToPath(import.meta.url)),
    '../src/orbital/moonData.ts',
);

// Horizons' planet-system digit (the first digit of a satellite's id, eg
// 520 Taygete) -> the parent's Thing id. Earth's (3) is left out: Luna is
// its only moon, and astronomy-engine already places it.
const PLANET_PARENTS = {
    4: 'mars',
    5: 'jupiter',
    6: 'saturn',
    7: 'uranus',
    8: 'neptune',
    9: 'pluto',
};

// Minor-planet number -> Thing id, for the minor bodies on the map whose
// moons Horizons carries. Horizons numbers minor planet N's system as
// 20000000 + N, its moon as 1 followed by that (eg Weywot, Quaoar's moon,
// is 120050000), and its primary body as 9 followed by that.
const SMALL_BODY_PARENTS = {
    617: 'patroclus',
    50000: 'quaoar',
    65803: 'didymos',
    90482: 'orcus',
    120347: 'salacia',
    136199: 'eris',
    469705: 'kagara',
};
const HORIZONS_MINOR_PLANET_OFFSET = 20_000_000;

// For each moon of a minor planet that Horizons carries: its size and mass
// from Wikipedia's List of Solar System objects by size (fetched
// 2026-11-30), since Horizons' header for these lists the system's (or no)
// values, not the moon's. Plus its Wikipedia article, where the moon's own
// name doesn't lead there.
const MINOR_PLANET_MOON_DATA = {
    Weywot: { diameterKm: 146, massKg: 1.485e18 },
    Vanth: { diameterKm: 442, massKg: 8.7e19 },
    Actaea: { diameterKm: 392, massKg: 2.0e19 },
    Dysnomia: { diameterKm: 615, massKg: 8.2e19 },
    Menoetius: { diameterKm: 102.8 },
    Dimorphos: { diameterKm: 0.17, wikipediaTitle: 'Dimorphos' },
    Haunu: { diameterKm: 122, wikipediaTitle: 'ǂKá̦gára and ǃHãunu' },
};

// Moons already hand-entered in thing.ts, with their own colors and checked
// physical data - by their Horizons names.
const HAND_ENTERED = new Set([
    'Phobos',
    'Deimos',
    'Io',
    'Europa',
    'Ganymede',
    'Callisto',
    'Himalia',
    'Amalthea',
    'Titan',
    'Mimas',
    'Enceladus',
    'Tethys',
    'Dione',
    'Rhea',
    'Hyperion',
    'Iapetus',
    'Phoebe',
    'Janus',
    'Miranda',
    'Ariel',
    'Umbriel',
    'Titania',
    'Oberon',
    'Triton',
    'Nereid',
    'Despina',
    'Galatea',
    'Larissa',
    'Proteus',
    'Charon',
]);

// Named moons that Horizons doesn't carry (or, like Daphnis, has no orbit
// for after its spacecraft data ends): orbit size and period from Wikipedia
// and the papers it cites (fetched 2026-11-30), as circles, since none of
// these publishes where along its orbit the moon is on a given date - so
// epochAngleDeg is a placeholder (0), and only the distance from the parent
// is real. Eccentric ones (eg Namaka's e = 0.22, Pabu's 0.47) are drawn as
// circles too, their periapsis directions being unknown here, and
// Sawiskera's retrograde orbit as a prograde one. Diameters are Wikipedia's
// (most assume the moon is as bright as its primary).
const MANUAL_MOONS = [
    {
        name: 'Daphnis',
        parentID: 'saturn',
        semiMajorAxisKm: 136505.5,
        orbitalPeriodDays: 0.5940798,
        diameterKm: 7.8,
        wikipediaTitle: 'Daphnis (moon)',
    },
    {
        name: "Hi'iaka",
        parentID: 'haumea',
        semiMajorAxisKm: 49371,
        orbitalPeriodDays: 49.462,
        diameterKm: 370,
        massKg: 1.6e19,
        wikipediaTitle: 'Hiʻiaka (moon)',
    },
    {
        name: 'Namaka',
        parentID: 'haumea',
        semiMajorAxisKm: 25506,
        orbitalPeriodDays: 18.2783,
        diameterKm: 150,
        massKg: 1.18e18,
        wikipediaTitle: 'Namaka (moon)',
    },
    {
        name: 'Ilmarë',
        parentID: 'varda',
        semiMajorAxisKm: 4815,
        orbitalPeriodDays: 5.750824,
        diameterKm: 403,
        massKg: 2.2e19,
        wikipediaTitle: 'Ilmarë',
    },
    {
        name: 'Xiangliu',
        parentID: 'gonggong',
        semiMajorAxisKm: 24021,
        orbitalPeriodDays: 25.22073,
        // Published only as somewhere in 40-100 km.
        diameterKm: 70,
        wikipediaTitle: 'Xiangliu (moon)',
    },
    {
        name: 'Tinia',
        parentID: 'uni',
        semiMajorAxisKm: 4750,
        orbitalPeriodDays: 8.3095,
        diameterKm: 181,
        wikipediaTitle: 'Tinia (moon)',
    },
    {
        name: "G!ò'é !Hú",
        parentID: 'gkunhomdima',
        semiMajorAxisKm: 6000,
        orbitalPeriodDays: 11.31473,
        diameterKm: 142,
        // No article of its own: covered in its primary's.
        wikipediaTitle: '229762 Gǃkúnǁʼhòmdímà',
    },
    {
        // Lempo's close partner: Lempo and Hiisi orbit each other, with
        // Paha orbiting the pair.
        name: 'Hiisi',
        parentID: 'lempo',
        semiMajorAxisKm: 867,
        orbitalPeriodDays: 1.9,
        diameterKm: 251,
        wikipediaTitle: 'Hiisi (moon)',
    },
    {
        name: 'Paha',
        parentID: 'lempo',
        semiMajorAxisKm: 7411,
        orbitalPeriodDays: 50.302,
        diameterKm: 132,
        massKg: 7.67e17,
        wikipediaTitle: 'Paha (moon)',
    },
    {
        // Orbit from Grundy et al. 2007, which Wikipedia's article on Ceto
        // doesn't give.
        name: 'Phorcys',
        parentID: 'ceto',
        semiMajorAxisKm: 1840,
        orbitalPeriodDays: 9.554,
        diameterKm: 132,
        wikipediaTitle: 'Phorcys (moon)',
    },
    {
        name: 'Sawiskera',
        parentID: 'teharonhiawako',
        semiMajorAxisKm: 27670,
        orbitalPeriodDays: 828.76,
        diameterKm: 129,
        wikipediaTitle: 'Sawiskera (moon)',
    },
    {
        name: 'Thorondor',
        parentID: 'manwe',
        semiMajorAxisKm: 6674,
        orbitalPeriodDays: 110.17,
        diameterKm: 108,
        wikipediaTitle: 'Thorondor (moon)',
    },
    {
        name: 'Pabu',
        parentID: 'borasisi',
        semiMajorAxisKm: 4528,
        orbitalPeriodDays: 46.2888,
        diameterKm: 105,
        wikipediaTitle: 'Pabu (moon)',
    },
    {
        name: 'Echidna',
        parentID: 'typhon',
        semiMajorAxisKm: 1729,
        orbitalPeriodDays: 18.99,
        diameterKm: 89,
        wikipediaTitle: 'Echidna (moon)',
    },
    {
        // Sila's near-twin: the two orbit each other.
        name: 'Nunam',
        parentID: 'sila',
        semiMajorAxisKm: 2777,
        orbitalPeriodDays: 12.51,
        diameterKm: 236,
        wikipediaTitle: '79360 Sila–Nunam',
    },
    {
        name: 'Linus',
        parentID: 'kalliope',
        semiMajorAxisKm: 1063,
        orbitalPeriodDays: 3.596,
        diameterKm: 28,
        wikipediaTitle: 'Linus (moon)',
    },
    {
        name: 'Skamandrios',
        parentID: 'hektor',
        semiMajorAxisKm: 623.5,
        orbitalPeriodDays: 2.9651,
        // Published as 10-15 km.
        diameterKm: 12,
        wikipediaTitle: 'Skamandrios (moon)',
    },
    {
        name: 'Romulus',
        parentID: 'sylvia',
        semiMajorAxisKm: 1351.35,
        orbitalPeriodDays: 3.6496,
        diameterKm: 23.1,
        wikipediaTitle: 'Romulus (moon)',
    },
    {
        name: 'Remus',
        parentID: 'sylvia',
        semiMajorAxisKm: 706,
        orbitalPeriodDays: 1.3788,
        diameterKm: 7,
        wikipediaTitle: 'Remus (moon)',
    },
    {
        name: 'Petit-Prince',
        parentID: 'eugenia',
        semiMajorAxisKm: 1184,
        orbitalPeriodDays: 4.766,
        diameterKm: 13,
        wikipediaTitle: 'Petit-Prince (moon)',
    },
    {
        name: 'Pichi üñëm',
        parentID: 'alauda',
        semiMajorAxisKm: 1226.5,
        orbitalPeriodDays: 4.91,
        diameterKm: 3.5,
        wikipediaTitle: 'Pichi üñëm',
    },
    {
        name: 'Alexhelios',
        parentID: 'kleopatra',
        semiMajorAxisKm: 678,
        orbitalPeriodDays: 2.32,
        diameterKm: 8.9,
        wikipediaTitle: '216 Kleopatra',
    },
    {
        name: 'Cleoselene',
        parentID: 'kleopatra',
        semiMajorAxisKm: 454,
        orbitalPeriodDays: 1.24,
        diameterKm: 6.9,
        wikipediaTitle: '216 Kleopatra',
    },
    {
        // Only roughly known: Wikipedia gives about 90 km and about 20
        // hours, from Galileo's 1993 flyby.
        name: 'Dactyl',
        parentID: 'ida',
        semiMajorAxisKm: 90,
        orbitalPeriodDays: 0.83,
        diameterKm: 1.4,
        wikipediaTitle: 'Dactyl (moon)',
    },
];

// For moons with no listed radius: typical of the dark, captured irregular
// moons that make up nearly all of them.
const ASSUMED_ALBEDO = 0.04;
const KM_PER_AU = 149_597_870.7;

// Every named moon in Horizons' body list whose parent is on the map, as
// { name, horizonsId, parentID, center }.
async function listMoons() {
    const text = await horizons({ COMMAND: "'MB'", MAKE_EPHEM: 'NO' });
    const moons = [];
    for (const line of text.split('\n')) {
        // Fixed-width columns: the id right-aligned in the first 9
        // characters, then the name from column 11.
        const id = line.slice(0, 9).trim();
        const name = line.slice(11, 46).trim();
        // Unnamed moons are listed by designation (eg S2003_J18), or by
        // a number (eg '2003 UN284 1'); a primary body or barycenter has
        // its role in parentheses.
        if (!/^\d+$/.test(id) || !name || /[\d(]/.test(name)) {
            continue;
        }
        const parent = moonParent(id);
        if (parent && !HAND_ENTERED.has(name)) {
            moons.push({ name, horizonsId: id, ...parent });
        }
    }
    return moons;
}

// A Horizons satellite id's parent Thing id and Horizons center, or
// undefined if it isn't a moon of anything on the map.
function moonParent(id) {
    // Planetary satellites: eg 520, or 55501. (A planet itself is N99.)
    if (/^[4-9]\d\d$/.test(id) || /^[4-9]5\d{3}$/.test(id)) {
        const parentID = PLANET_PARENTS[id[0]];
        return id.endsWith('99') || !parentID
            ? undefined
            : { parentID, center: `500@${id[0]}99` };
    }
    // Minor-planet satellites: 1 + the system's 8-digit id.
    if (/^1\d{8}$/.test(id)) {
        const parentID =
            SMALL_BODY_PARENTS[
                Number(id.slice(1)) - HORIZONS_MINOR_PLANET_OFFSET
            ];
        return parentID
            ? { parentID, center: `500@9${id.slice(1)}`, minorPlanetMoon: true }
            : undefined;
    }
    return undefined;
}

// One moon's orbit and physical data from Horizons, or undefined (with a
// warning) if Horizons has no ephemeris for it at EPOCH_JD.
async function fetchMoon(moon) {
    const { text, orbit } = await fetchElements(moon.horizonsId, moon.center);
    if (!orbit) {
        console.warn(`Skipping ${moon.name}: no elements from Horizons`);
        return undefined;
    }
    if (moon.minorPlanetMoon) {
        return {
            name: moon.name,
            parentID: moon.parentID,
            ...orbit,
            ...MINOR_PLANET_MOON_DATA[moon.name],
        };
    }
    const { diameterKm, diameterEstimated } = diameter(text);
    const massKg = mass(text);
    return {
        name: moon.name,
        parentID: moon.parentID,
        ...orbit,
        ...(diameterKm !== undefined ? { diameterKm } : {}),
        ...(diameterEstimated ? { diameterEstimated: true } : {}),
        ...(massKg !== undefined ? { massKg } : {}),
    };
}

// From the header of a Horizons lookup: a planetary satellite's
// 'Radius (km),mean = 16 +- 4', or a minor-planet satellite's 'RAD= 350';
// failing both, an estimate from its absolute magnitude ('V(1,0) = +15.4',
// or 'H= 5.6').
function diameter(text) {
    const radius =
        text.match(/Radius \(km\)[^=\n]*=\s*([\d.]+)/)?.[1] ??
        text.match(/\bRAD=\s*([\d.]+)/)?.[1];
    if (radius !== undefined && +radius > 0) {
        return { diameterKm: round(2 * +radius, 3) };
    }
    const magnitude =
        text.match(/V\(1,0\)\s*=\s*([+-]?[\d.]+)/)?.[1] ??
        text.match(/\bH[=~]\s*([+-]?[\d.]+)/)?.[1];
    if (magnitude === undefined) {
        return {};
    }
    // The standard asteroid size-brightness relation.
    const estimate =
        (1329 / Math.sqrt(ASSUMED_ALBEDO)) * 10 ** (-+magnitude / 5);
    return { diameterKm: round(estimate, 2), diameterEstimated: true };
}

// Each moon's Wikipedia article title, or undefined where none is found:
// '<name> (moon)' if that's an article, else '<name>' if that's an article
// that calls itself a moon or satellite in its short description, else, for
// a planet's moon, its planet's 'Moons of ...' list.
async function wikipediaTitles(moons) {
    const candidates = moons.flatMap((moon) => [
        `${moon.name} (moon)`,
        moon.name,
    ]);
    const pages = new Map();
    // The API takes up to 50 titles at a time.
    for (let i = 0; i < candidates.length; i += 50) {
        const query = new URLSearchParams({
            action: 'query',
            format: 'json',
            redirects: '1',
            prop: 'pageprops|description',
            ppprop: 'disambiguation',
            titles: candidates.slice(i, i + 50).join('|'),
        });
        const result = (
            await fetchWithRetries(`${WIKIPEDIA_API}?${query}`, {
                headers: { 'User-Agent': 'spacemap-fetch/1.0' },
            })
        ).query;
        // Follow each requested title through normalization and redirects
        // to the page it ends up at.
        const renamed = new Map(
            [...(result.normalized ?? []), ...(result.redirects ?? [])].map(
                ({ from, to }) => [from, to],
            ),
        );
        const byTitle = new Map(
            Object.values(result.pages).map((page) => [page.title, page]),
        );
        for (const title of candidates.slice(i, i + 50)) {
            let final = title;
            for (let hops = 0; renamed.has(final) && hops < 3; hops++) {
                final = renamed.get(final);
            }
            pages.set(title, byTitle.get(final));
        }
    }
    const isArticle = (page) =>
        page !== undefined &&
        !('missing' in page) &&
        !('disambiguation' in (page.pageprops ?? {}));
    return moons.map((moon) => {
        const moonPage = pages.get(`${moon.name} (moon)`);
        if (isArticle(moonPage)) {
            return moonPage.title;
        }
        const namePage = pages.get(moon.name);
        if (
            isArticle(namePage) &&
            /moon|satellite/i.test(namePage.description ?? '')
        ) {
            return namePage.title;
        }
        const planet = Object.values(PLANET_PARENTS).includes(moon.parentID)
            ? moon.parentID[0].toUpperCase() + moon.parentID.slice(1)
            : undefined;
        if (planet) {
            return `Moons of ${planet}`;
        }
        console.warn(`No Wikipedia article found for ${moon.name}`);
        return undefined;
    });
}

async function main() {
    const listed = await listMoons();
    console.log(`${listed.length} named moons to fetch from Horizons`);
    const fetched = [];
    // One at a time, to go easy on Horizons.
    for (const moon of listed) {
        const result = await fetchMoon(moon);
        if (result) {
            fetched.push(result);
        }
    }
    const manual = MANUAL_MOONS.map(
        ({ semiMajorAxisKm, wikipediaTitle, ...moon }) => ({
            ...moon,
            semiMajorAxisAu: round(semiMajorAxisKm / KM_PER_AU, 8),
            epochAngleDeg: 0,
            eccentricity: 0,
            wikipediaTitle,
        }),
    );
    // Only for the moons that don't have a title yet (from
    // MINOR_PLANET_MOON_DATA).
    const untitled = fetched.filter((moon) => !moon.wikipediaTitle);
    const titles = await wikipediaTitles(untitled);
    const moons = [
        ...fetched.map((moon) => {
            const i = untitled.indexOf(moon);
            return i >= 0 && titles[i]
                ? { ...moon, wikipediaTitle: titles[i] }
                : moon;
        }),
        ...manual,
    ];

    const lines = [
        '// GENERATED by scripts/fetchMoons.mjs (npm run fetchmoons) from JPL',
        `// Horizons on ${new Date().toISOString().slice(0, 10)} - don't edit by hand. See that script`,
        '// for where each field comes from.',
        '',
        "import { GeneratedMoon } from './types';",
        '',
        'export const GENERATED_MOONS: GeneratedMoon[] = [',
        ...moons.map((moon) => `    ${JSON.stringify(moon)},`),
        '];',
        '',
    ];
    writeFileSync(OUTPUT, lines.join('\n'));
    console.log(`Wrote ${moons.length} moons to ${OUTPUT}`);
}

await main();
