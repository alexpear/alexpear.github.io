// Fetches the orbits of the named asteroids and comets in Wikipedia's List
// of Solar System objects by size from JPL Horizons, and writes them to
// src/orbital/smallBodyData.ts - checked in, so the map never waits on (or
// depends on) Horizons at runtime.
//
//     npm run fetchsmallbodies
//
// Which bodies: every one in that list (as of 2026-11-30) that orbits the
// Sun, has a name rather than only a designation like 2007 OR10, and isn't
// already in thing.ts - typed in below (ASTEROIDS, COMETS), since the list
// isn't a stable thing to parse. Left out: interstellar 3I/ATLAS and
// Tsuchinshan-ATLAS, on open orbits the map can't draw, and EN131090, a
// meteoroid that grazed Earth's atmosphere once in 1990. The named moons of
// these bodies are in fetchMoons.mjs.
//
// Each body's orbit is its osculating elements at EPOCH_JD, relative to the
// Sun, in the ecliptic-of-J2000 frame - the same as thing.ts' hand-entered
// asteroids - so rerun this whenever SIMPLE_ORBIT_EPOCH moves. Planets'
// pulls bend these orbits slowly: fine for years around EPOCH_JD, except for
// a comet whose latest orbit solution is from long ago (eg the Great Comet
// of 1811), which shows where its orbit lies rather than where it is.
// A long-period comet whose orbit about the Sun is momentarily open (eg
// Bernardinelli-Bernstein, pulled on by the planets) is fetched relative to
// the Solar System's center of mass instead, where its orbit is closed.
//
// Diameters are from the list (twice its mean radius); mass is Horizons'
// GM / G, only where it lists a single value. Names that would clash with a
// moon or spacecraft already on the map (whose ids come from their names)
// get their number, as Wikipedia does: '52 Europa', '16 Psyche'.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchElements, mass } from './horizons.mjs';

const OUTPUT = join(
    dirname(fileURLToPath(import.meta.url)),
    '../src/orbital/smallBodyData.ts',
);

// [minor-planet number, name, Wikipedia article title, diameter in km], in
// the list's order (largest first).
const ASTEROIDS = [
    [307261, 'Máni', '307261 Máni', 796],
    [145451, 'Rumina', '145451 Rumina', 644],
    // [229762, 'Gǃkúnǁʼhòmdímà', '229762 Gǃkúnǁʼhòmdímà', 634],
    [78799, 'Xewioso', '78799 Xewioso', 566],
    [768325, 'Geyagugv', '768325 Geyagugv', 550],
    [2, 'Pallas', '2 Pallas', 512],
    [471143, 'Dziewanna', '471143 Dziewanna', 470],
    [10, 'Hygiea', '10 Hygiea', 432],
    [19521, 'Chaos', '19521 Chaos', 416],
    [38628, 'Huya', '38628 Huya', 406],
    [704, 'Interamnia', '704 Interamnia', 332],
    [52, '52 Europa', '52 Europa', 320],
    [511, 'Davida', '511 Davida', 298],
    [87, 'Sylvia', '87 Sylvia', 274],
    [47171, 'Lempo', '47171 Lempo', 272],
    [15, 'Eunomia', '15 Eunomia', 270],
    [31, 'Euphrosyne', '31 Euphrosyne', 268],
    [65, 'Cybele', '65 Cybele', 263],
    [3, '3 Juno', '3 Juno', 254],
    [184314, 'Mbabamwanawaresa', 'Mbabamwanawaresa', 252],
    [624, 'Hektor', '624 Hektor', 250],
    [10199, 'Chariklo', '10199 Chariklo', 249.6],
    [79360, 'Sila', '79360 Sila–Nunam', 248],
    [148780, 'Altjira', '148780 Altjira', 246],
    [324, 'Bamberga', '324 Bamberga', 228],
    [451, 'Patientia', '451 Patientia', 225.8],
    // [16, '16 Psyche', '16 Psyche', 224],
    [65489, 'Ceto', '65489 Ceto', 224],
    [532, 'Herculina', '532 Herculina', 222.4],
    [541132, 'Leleākūhonua', '541132 Leleākūhonua', 220],
    [88, 'Thisbe', '88 Thisbe', 218],
    [48, 'Doris', '48 Doris', 216],
    [19, 'Fortuna', '19 Fortuna', 211],
    [107, 'Camilla', '107 Camilla', 210],
    [24, 'Themis', '24 Themis', 208],
    [29, 'Amphitrite', '29 Amphitrite', 204],
    [13, 'Egeria', '13 Egeria', 202],
    [7, 'Iris', '7 Iris', 200],
    [130, 'Elektra', '130 Elektra', 199],
    [54598, 'Bienor', '54598 Bienor', 198],
    [2060, 'Chiron', '2060 Chiron', 196],
    [6, 'Hebe', '6 Hebe', 195],
    [375, 'Ursula', '375 Ursula', 193.6],
    [45, 'Eugenia', '45 Eugenia', 188],
    [121, 'Hermione', '121 Hermione', 188],
    [41, 'Daphne', '41 Daphne', 188],
    [94, 'Aurora', '94 Aurora', 187.6],
    [154, 'Bertha', '154 Bertha', 186.8],
    [88611, 'Teharonhiawako', '88611 Teharonhiawako', 178],
    [96, 'Aegle', '96 Aegle', 177.8],
    [372, 'Palma', '372 Palma', 173.6],
    [9, '9 Metis', '9 Metis', 173],
    [702, 'Alauda', '702 Alauda', 172],
    [153, 'Hilda', '153 Hilda', 170.6],
    [76, 'Freia', '76 Freia', 168.4],
    [911, 'Agamemnon', '911 Agamemnon', 166.6],
    [59, 'Elpis', '59 Elpis', 165.2],
    [354, 'Eleonora', '354 Eleonora', 165],
    [128, 'Nemesis', '128 Nemesis', 163],
    [85, '85 Io', '85 Io', 154.8],
    [93, 'Minerva', '93 Minerva', 154.16],
    [54, 'Alexandra', '54 Alexandra', 154.14],
    [39, 'Laetitia', '39 Laetitia', 154],
    [51, 'Nemausa', '51 Nemausa', 150],
    [22, 'Kalliope', '22 Kalliope', 150],
    [385446, 'Manwë', '385446 Manwë', 150],
    [49, 'Pales', '49 Pales', 149.8],
    [11, 'Parthenope', '11 Parthenope', 149],
    [95, 'Arethusa', '95 Arethusa', 148],
    [762, 'Pulcova', '762 Pulcova', 147.4],
    [8, 'Flora', '8 Flora', 146],
    [173, 'Ino', '173 Ino', 145],
    [145, 'Adeona', '145 Adeona', 144],
    [14, 'Irene', '14 Irene', 144],
    [47, 'Aglaja', '47 Aglaja', 142],
    [18, 'Melpomene', '18 Melpomene', 141],
    [187, 'Lamberta', '187 Lamberta', 141],
    [617, 'Patroclus', '617 Patroclus', 140.4],
    [89, 'Julia', '89 Julia', 140],
    [42355, 'Typhon', '42355 Typhon', 138],
    [469705, 'ǂKá̦gára', '469705 ǂKá̦gára', 138],
    [20, 'Massalia', '20 Massalia', 135.6],
    [283, 'Emma', '283 Emma', 132.4],
    [146, 'Lucina', '146 Lucina', 131.8],
    [588, 'Achilles', '588 Achilles', 130],
    [70, 'Panopaea', '70 Panopaea', 128],
    [279, 'Thule', '279 Thule', 126.6],
    [66652, 'Borasisi', '66652 Borasisi', 126],
    [15760, 'Albion', '15760 Albion', 125],
    [46, 'Hestia', '46 Hestia', 124.2],
    [68, 'Leto', '68 Leto', 122.6],
    [92, 'Undina', '92 Undina', 120.92],
    [28, 'Bellona', '28 Bellona', 120.9],
    [78, 'Diana', '78 Diana', 120.6],
    [1173, 'Anchises', '1173 Anchises', 120.4],
    [74, '74 Galatea', '74 Galatea', 118.8],
    [1867, 'Deiphobus', '1867 Deiphobus', 118.2],
    [1172, 'Äneas', '1172 Äneas', 118.02],
    [216, 'Kleopatra', '216 Kleopatra', 118],
    [230, 'Athamantis', '230 Athamantis', 118],
    [1437, 'Diomedes', '1437 Diomedes', 117.78],
    [81, 'Terpsichore', '81 Terpsichore', 117.8],
    [12, 'Victoria', '12 Victoria', 116],
    [34, 'Circe', '34 Circe', 115.4],
    [38, '38 Leda', '38 Leda', 115.4],
    [1143, 'Odysseus', '1143 Odysseus', 114.6],
    [2241, 'Alcathous', '2241 Alcathous', 113.6],
    [56, 'Melete', '56 Melete', 113.24],
    [57, 'Mnemosyne', '57 Mnemosyne', 112.6],
    [659, 'Nestor', '659 Nestor', 112.4],
    [40, 'Harmonia', '40 Harmonia', 111.2],
    [69, 'Hesperia', '69 Hesperia', 110],
    [27, 'Euterpe', '27 Euterpe', 109.8],
    [1583, 'Antilochus', '1583 Antilochus', 108.8],
    [23, 'Thalia', '23 Thalia', 107.6],
    [62, 'Erato', '62 Erato', 107],
    [5, 'Astraea', '5 Astraea', 106.6],
    [221, 'Eos', '221 Eos', 103.52],
    [91, 'Aegina', '91 Aegina', 103.4],
    [35, 'Leukothea', '35 Leukothea', 103],
    [42, 'Isis', '42 Isis', 102.8],
    [97, 'Klotho', '97 Klotho', 100.8],
    [1208, 'Troilus', '1208 Troilus', 100.6],
    [233, 'Asterope', '233 Asterope', 99.6],
    [5145, 'Pholus', '5145 Pholus', 99],
    [21, 'Lutetia', '21 Lutetia', 98],
    [53, 'Kalypso', '53 Kalypso', 98],
    [626, 'Notburga', '626 Notburga', 96.8],
    [26, 'Proserpina', '26 Proserpina', 94.8],
    [30, 'Urania', '30 Urania', 88],
    [63, 'Ausonia', '63 Ausonia', 93],
    [83, 'Beatrix', '83 Beatrix', 89.6],
    [58, 'Concordia', '58 Concordia', 89.62],
    [2920, 'Automedon', '2920 Automedon', 88.58],
    [90, 'Antiope', '90 Antiope', 87.8],
    [61, 'Danaë', '61 Danaë', 86],
    [17, 'Thetis', '17 Thetis', 84.8],
    [55, '55 Pandora', '55 Pandora', 84.8],
    [379, 'Huenna', '379 Huenna', 84.78],
    [50, 'Virginia', '50 Virginia', 84.08],
    [72, 'Feronia', '72 Feronia', 84],
    [4348, 'Poulydamas', '4348 Poulydamas', 82.14],
    [58534, 'Logos', '58534 Logos', 82],
    [71, 'Niobe', '71 Niobe', 80.8],
    [32, 'Pomona', '32 Pomona', 80.8],
    [55576, 'Amycus', '55576 Amycus', 76.4],
    [10370, 'Hylonome', '10370 Hylonome', 74],
    [3708, 'Socus', '3708 Socus', 75.66],
    [44, 'Nysa', '44 Nysa', 75],
    [66, 'Maja', '66 Maja', 71.8],
    [43, 'Ariadne', '43 Ariadne', 71.34],
    [112, 'Iphigenia', '112 Iphigenia', 71.08],
    [99, 'Dike', '99 Dike', 67.36],
    [60558, 'Echeclus', '60558 Echeclus', 64.6],
    [3548, 'Eurybates', '3548 Eurybates', 63.88],
    [79, 'Eurynome', '79 Eurynome', 63.48],
    [75, 'Eurydike', '75 Eurydike', 62.38],
    [25, 'Phocaea', '25 Phocaea', 61.06],
    [64, 'Angelina', '64 Angelina', 58.3],
    [82, 'Alkmene', '82 Alkmene', 57.62],
    [7066, 'Nessus', '7066 Nessus', 57],
    [142, 'Polana', '142 Polana', 54.82],
    [253, 'Mathilde', '253 Mathilde', 52.8],
    [944, 'Hidalgo', '944 Hidalgo', 52.4],
    [21900, 'Orus', '21900 Orus', 50.8],
    [113, '113 Amalthea', '113 Amalthea', 50.14],
    [73, 'Klytia', '73 Klytia', 44.6],
    [60, 'Echo', '60 Echo', 43.22],
    [167, 'Urda', '167 Urda', 39.936],
    [158, 'Koronis', '158 Koronis', 39.026],
    [52872, 'Okyrhoe', '52872 Okyrhoe', 36],
    [11351, 'Leucus', '11351 Leucus', 34.16],
    [486958, 'Arrokoth', '486958 Arrokoth', 31.7],
    [243, 'Ida', '243 Ida', 31.4],
    [20461, 'Dioretsa', '20461 Dioretsa', 28],
    [15094, 'Polymele', '15094 Polymele', 21.096],
    [951, 'Gaspra', '951 Gaspra', 12.532],
    [2685, 'Masursky', '2685 Masursky', 10.744],
    [1509, 'Esclangona', '1509 Esclangona', 8.17],
    [5029, 'Ireland', '5029 Ireland', 6],
    [3200, 'Phaethon', '3200 Phaethon', 5.8],
    [2867, 'Šteins', '2867 Šteins', 5.16],
    [163693, 'Atira', '163693 Atira', 4.8],
    [5535, 'Annefrank', '5535 Annefrank', 4.8],
    [3749, 'Balam', '3749 Balam', 4.66],
    [3122, 'Florence', '3122 Florence', 4.402],
    [2577, 'Litva', '2577 Litva', 4.23],
    [52246, 'Donaldjohanson', '52246 Donaldjohanson', 3.896],
    [9500, 'Camelot', '9500 Camelot', 3.8],
    [4183, 'Cuno', '4183 Cuno', 3.652],
    [4179, 'Toutatis', '4179 Toutatis', 3.032],
    [514107, 'Kaʻepaokaʻāwela', '514107 Kaʻepaokaʻāwela', 3],
    [6478, 'Gault', '6478 Gault', 2.8],
    [132524, 'APL', '132524 APL', 2.5],
    [3752, 'Camillo', '3752 Camillo', 2.306],
    [3753, 'Cruithne', '3753 Cruithne', 2.072],
    [2100, 'Ra-Shalom', '2100 Ra-Shalom', 1.98],
    [1620, 'Geographos', '1620 Geographos', 1.96],
    [1981, 'Midas', '1981 Midas', 1.95],
    [4486, 'Mithra', '4486 Mithra', 1.849],
    [2102, 'Tantalus', '2102 Tantalus', 1.649],
    [9969, 'Braille', '9969 Braille', 1.64],
    [1862, 'Apollo', '1862 Apollo', 1.5],
    [1566, 'Icarus', '1566 Icarus', 1.46],
    [4769, 'Castalia', '4769 Castalia', 1.4],
    [66391, 'Moshup', '66391 Moshup', 1.317],
    [3908, 'Nyx', '3908 Nyx', 1],
    [274301, 'Wikipedia', '274301 Wikipedia', 0.95],
    [100000, 'Astronautica', '100000 Astronautica', 0.94],
    [162173, 'Ryugu', '162173 Ryugu', 0.865],
    [69230, 'Hermes', '69230 Hermes', 0.8],
    [65803, 'Didymos', '65803 Didymos', 0.78],
    [152830, 'Dinkinesh', '152830 Dinkinesh', 0.738],
    [2062, 'Aten', '2062 Aten', 0.73],
    [6489, 'Golevka', '6489 Golevka', 0.53],
    [101955, 'Bennu', '101955 Bennu', 0.49006],
    [98943, 'Torifune', '98943 Torifune', 0.465],
    [25143, 'Itokawa', '25143 Itokawa', 0.346],
    [4660, 'Nereus', '4660 Nereus', 0.33],
    [99942, 'Apophis', '99942 Apophis', 0.325],
    [524522, 'Zoozve', '524522 Zoozve', 0.236],
    [2340, 'Hathor', '2340 Hathor', 0.21],
    [164207, 'Cardea', '164207 Cardea', 0.163],
    [54509, 'YORP', '54509 YORP', 0.1236],
    [367943, 'Duende', '367943 Duende', 0.0475],
    [469219, 'Kamoʻoalewa', '469219 Kamoʻoalewa', 0.041],
];

// [designation, name, Wikipedia article title, diameter in km] - nucleus
// diameters.
const COMETS = [
    [
        'C/2014 UN271',
        'Bernardinelli–Bernstein',
        'C/2014 UN271 (Bernardinelli-Bernstein)',
        120,
    ],
    ['29P', 'Schwassmann–Wachmann 1', '29P/Schwassmann–Wachmann', 60.4],
    ['C/1811 F1', 'Great Comet of 1811', 'Great Comet of 1811', 30],
    ['9P', 'Tempel 1', 'Tempel 1', 6],
    ['19P', 'Borrelly', '19P/Borrelly', 5.32],
    ['81P', 'Wild 2', '81P/Wild', 4.266],
    ['67P', 'Churyumov–Gerasimenko', '67P/Churyumov–Gerasimenko', 4],
    ['103P', 'Hartley 2', '103P/Hartley', 1.14],
    ['252P', '252P/LINEAR', '252P/LINEAR', 0.6],
];

const HELIOCENTRIC = '500@10';
const BARYCENTRIC = '500@0';

// One body's orbit from Horizons, relative to the Sun if that orbit is
// closed, else to the Solar System barycenter - or undefined (with a
// warning) if neither is.
async function fetchOrbit(command, name) {
    let { text, orbit } = await fetchElements(command, HELIOCENTRIC);
    if (orbit && orbit.eccentricity >= 1) {
        ({ text, orbit } = await fetchElements(command, BARYCENTRIC));
    }
    if (!orbit || !(orbit.eccentricity < 1)) {
        console.warn(`Skipping ${name}: no closed orbit from Horizons`);
        return undefined;
    }
    const massKg = mass(text);
    return { ...orbit, ...(massKg !== undefined ? { massKg } : {}) };
}

async function main() {
    const bodies = [];
    // One at a time, to go easy on Horizons.
    for (const [number, name, wikipediaTitle, diameterKm] of ASTEROIDS) {
        const orbit = await fetchOrbit(`${number};`, name);
        if (orbit) {
            bodies.push({
                name,
                kind: 'asteroid',
                parentID: 'sol',
                ...orbit,
                diameterKm,
                wikipediaTitle,
            });
        }
    }
    for (const [designation, name, wikipediaTitle, diameterKm] of COMETS) {
        // CAP: a periodic comet's solution for its current apparition.
        const command = /^\d+P$/.test(designation)
            ? `DES=${designation};CAP;`
            : `DES=${designation};`;
        const orbit = await fetchOrbit(command, name);
        if (orbit) {
            bodies.push({
                name,
                aliases: [designation],
                kind: 'comet',
                parentID: 'sol',
                ...orbit,
                diameterKm,
                wikipediaTitle,
            });
        }
    }

    const lines = [
        '// GENERATED by scripts/fetchSmallBodies.mjs (npm run fetchsmallbodies)',
        `// from JPL Horizons on ${new Date().toISOString().slice(0, 10)} - don't edit by hand. See that`,
        '// script for where each field comes from.',
        '',
        "import { GeneratedSmallBody } from './types';",
        '',
        'export const GENERATED_SMALL_BODIES: GeneratedSmallBody[] = [',
        ...bodies.map((body) => `    ${JSON.stringify(body)},`),
        '];',
        '',
    ];
    writeFileSync(OUTPUT, lines.join('\n'));
    console.log(`Wrote ${bodies.length} asteroids and comets to ${OUTPUT}`);
}

await main();
