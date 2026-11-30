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
//
// Wikipedia article titles are looked up too (see wikipediaTitles()), since
// most moons share a name with something else.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
const OUTPUT = join(
    dirname(fileURLToPath(import.meta.url)),
    '../src/orbital/moonData.ts',
);

// SIMPLE_ORBIT_EPOCH in thing.ts (2026-11-05), as a TDB Julian day.
const EPOCH_JD = '2461349.5';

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
// moons Horizons carries (as satellite 1NNNNNNNN of primary 9NNNNNNNN).
// Other minor-planet moons in Horizons (eg Dimorphos) are skipped, since
// their primary isn't on the map.
const SMALL_BODY_PARENTS = {
    50000: 'quaoar',
    90482: 'orcus',
    120347: 'salacia',
    136199: 'eris',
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

// Named moons of minor bodies on the map that Horizons doesn't carry: orbit
// size and period from the papers Wikipedia cites (fetched 2026-11-30), as
// circles, since none of these publishes where along its orbit the moon is
// on a given date - so epochAngleDeg is a placeholder (0), and only the
// distance from the parent is real. Namaka's orbit (e = 0.22) is drawn as
// a circle too, its periapsis direction being unknown here.
const MANUAL_MOONS = [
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
];

// For moons with no listed radius: typical of the dark, captured irregular
// moons that make up nearly all of them.
const ASSUMED_ALBEDO = 0.04;
// km^3 kg^-1 s^-2, for mass = GM / G.
const G = 6.6743e-20;
const KM_PER_AU = 149_597_870.7;

async function fetchWithRetries(url, options) {
    for (let attempt = 0; ; attempt++) {
        try {
            const response = await fetch(url, options);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            if (attempt >= 3) {
                throw error;
            }
            await new Promise((resolve) =>
                setTimeout(resolve, 2000 * (attempt + 1)),
            );
        }
    }
}

async function horizons(params) {
    const query = new URLSearchParams({ format: 'json', ...params });
    return (await fetchWithRetries(`${API}?${query}`)).result;
}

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
    // Minor-planet satellites: 1 + the primary's 8-digit number.
    if (/^1\d{8}$/.test(id)) {
        const parentID = SMALL_BODY_PARENTS[Number(id.slice(1))];
        return parentID
            ? { parentID, center: `500@9${id.slice(1)}` }
            : undefined;
    }
    return undefined;
}

// One moon's orbit and physical data from Horizons, or undefined (with a
// warning) if Horizons has no ephemeris for it at EPOCH_JD.
async function fetchMoon(moon) {
    const text = await horizons({
        COMMAND: `'${moon.horizonsId}'`,
        OBJ_DATA: 'YES',
        MAKE_EPHEM: 'YES',
        EPHEM_TYPE: 'ELEMENTS',
        CENTER: `'${moon.center}'`,
        REF_PLANE: 'ECLIPTIC',
        REF_SYSTEM: 'J2000',
        OUT_UNITS: 'AU-D',
        CSV_FORMAT: 'YES',
        TLIST: `'${EPOCH_JD}'`,
    });
    const row = text.match(/\$\$SOE\s*([^\n]*)/)?.[1];
    if (!row) {
        console.warn(`Skipping ${moon.name}: no elements at ${EPOCH_JD}`);
        return undefined;
    }
    // CSV columns: JDTDB, date, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR.
    const cells = row.split(',').map((cell) => cell.trim());
    // Past 90 degrees, the orbit runs clockwise seen from ecliptic north -
    // see Thing.retrograde for these longitudes' convention.
    const retrograde = +cells[4] > 90;
    const sign = retrograde ? -1 : 1;
    const node = +cells[5];
    const argument = +cells[6];
    const meanAnomaly = +cells[9];
    const { diameterKm, diameterEstimated } = diameter(text);
    const massKg = mass(text);
    return {
        name: moon.name,
        parentID: moon.parentID,
        orbitalPeriodDays: round(+cells[13], 8),
        semiMajorAxisAu: round(+cells[11], 8),
        eccentricity: round(+cells[2], 6),
        periapsisLongitudeDeg: round(wrapDegrees(node + sign * argument), 6),
        epochAngleDeg: round(
            wrapDegrees(node + sign * (argument + meanAnomaly)),
            6,
        ),
        ...(retrograde ? { retrograde: true } : {}),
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

// GM / G, from 'GM (km^3/s^2) = 0.00047574' or 'GM= 0.12' - but not from a
// range like 'GM= 9.56 - 29.7', or a GM of 0.
function mass(text) {
    const gm =
        text.match(/GM \(km\^3\/s\^2\)\s*=\s*([\d.]+(?:[Ee][+-]?\d+)?)/)?.[1] ??
        text.match(/\bGM=\s*([\d.]+)(?!\s*-)/)?.[1];
    return gm !== undefined && +gm > 0 ? round(+gm / G, 3) : undefined;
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

function wrapDegrees(degrees) {
    return ((degrees % 360) + 360) % 360;
}

function round(value, significantDigits) {
    return Number(value.toPrecision(significantDigits));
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
    const titles = await wikipediaTitles(fetched);
    const moons = [
        ...fetched.map((moon, i) =>
            titles[i] ? { ...moon, wikipediaTitle: titles[i] } : moon,
        ),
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
