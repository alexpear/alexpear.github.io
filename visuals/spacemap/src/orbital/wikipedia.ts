// Each Thing's English Wikipedia article, for the link at the bottom of its
// info pane (ThingMenu).

import { Thing } from './thing';

const WIKIPEDIA_BASE_URL = 'https://en.wikipedia.org/wiki/';

// Article titles, by Thing id, for every Thing whose own name doesn't
// already lead to the right article: mostly names that land on a
// disambiguation page (eg 'Io') or on something else entirely (eg 'Fermi',
// the physicist). A Thing not listed here links to its own wikipediaTitle
// if it has one (every generated moon - see moonData.ts), else to the
// article titled with its name - fine when that title is unique or
// redirects to the right place (eg 'JWST'). Checked against Wikipedia's API
// in Nov 2026.
const WIKIPEDIA_TITLES: Record<string, string> = {
    // Natural bodies
    sol: 'Sun',
    mercury: 'Mercury (planet)',
    luna: 'Moon',
    phobos: 'Phobos (moon)',
    deimos: 'Deimos (moon)',
    ceres: 'Ceres (dwarf planet)',
    vesta: '4 Vesta',
    aethra: '132 Aethra',
    ganymed: '1036 Ganymed',
    ingeborg: '391 Ingeborg',
    eros: '433 Eros',
    'don-quixote': '3552 Don Quixote',
    io: 'Io (moon)',
    europa: 'Europa (moon)',
    ganymede: 'Ganymede (moon)',
    callisto: 'Callisto (moon)',
    himalia: 'Himalia (moon)',
    amalthea: 'Amalthea (moon)',
    titan: 'Titan (moon)',
    tethys: 'Tethys (moon)',
    dione: 'Dione (moon)',
    rhea: 'Rhea (moon)',
    hyperion: 'Hyperion (moon)',
    iapetus: 'Iapetus (moon)',
    phoebe: 'Phoebe (moon)',
    janus: 'Janus (moon)',
    miranda: 'Miranda (moon)',
    ariel: 'Ariel (moon)',
    titania: 'Titania (moon)',
    oberon: 'Oberon (moon)',
    triton: 'Triton (moon)',
    nereid: 'Nereid (moon)',
    despina: 'Despina (moon)',
    galatea: 'Galatea (moon)',
    larissa: 'Larissa (moon)',
    proteus: 'Proteus (moon)',
    charon: 'Charon (moon)',
    orcus: 'Orcus (dwarf planet)',
    achlys: '208996 Achlys',
    ixion: '28978 Ixion',
    ritona: '145452 Ritona',
    mani: '307261 Máni',
    goibniu: '90568 Goibniu',
    salacia: '120347 Salacia',
    uni: '55637 Uni',
    varuna: '20000 Varuna',
    varda: '174567 Varda',
    aya: '55565 Aya',
    chiminigagua: '532037 Chiminigagua',
    gonggong: 'Gonggong (dwarf planet)',
    eris: 'Eris (dwarf planet)',
    sedna: 'Sedna (dwarf planet)',

    // Spacecraft
    hera: 'Hera (space mission)',
    lucy: 'Lucy (spacecraft)',
    psyche: 'Psyche (spacecraft)',
    mmx: 'Martian Moons eXploration',
    tiangong: 'Tiangong space station',
    chandra: 'Chandra X-ray Observatory',
    sdo: 'Solar Dynamics Observatory',
    fermi: 'Fermi Gamma-ray Space Telescope',
    aqua: 'Aqua (satellite)',
    'himawari-9': 'Himawari 9',
    'lageos-1': 'LAGEOS',
    'x-37b-otv-8': 'Boeing X-37',
    lro: 'Lunar Reconnaissance Orbiter',
    // THEMIS-B and -C are the two THEMIS probes later sent to Luna (as
    // ARTEMIS), which has no article of its own.
    'themis-b': 'THEMIS',
    'themis-c': 'THEMIS',
    // No article of their own either: the orbit they're named for.
    'dro-a': 'Distant retrograde orbit',
    'dro-b': 'Distant retrograde orbit',
    mro: 'Mars Reconnaissance Orbiter',
    tgo: 'Trace Gas Orbiter',
    hope: 'Emirates Mars Mission',
    juno: 'Juno (spacecraft)',
};

// Every Lagrange point links to this list, at its own section if there is
// one (see lagrangeSectionAnchor).
const LAGRANGE_LIST_TITLE = 'List of objects at Lagrange points';

// The list's sections for one Lagrange point (or a pair of them), keyed by
// the point's name as the list writes it (see lagrangeListName). Only the
// sections with a heading that names the point: the list's other
// per-point headings are just 'L4' or 'L5', whose anchors get a number
// added to tell them apart ('#L4_3' is Sun–Jupiter L4), which changes
// whenever the list adds or removes a section above them - so those points
// link to their pair's section instead.
const LAGRANGE_POINT_ANCHORS: Record<string, string> = {
    'Sun–Earth L1': 'Sun–Earth_L1',
    'Sun–Earth L2': 'Sun–Earth_L2',
    'Sun–Earth L3': 'Sun–Earth_L3',
    'Sun–Earth L4': 'Sun–Earth_L4',
    'Sun–Earth L5': 'Sun–Earth_L5',
    'Earth–Moon L2': 'Earth–Moon_L2',
    'Earth–Moon L4': 'Earth–Moon_L4_and_L5',
    'Earth–Moon L5': 'Earth–Moon_L4_and_L5',
    'Sun–Mars L1': 'Sun–Mars_L1',
    'Sun–Mars L4': 'Sun–Mars_L4_and_L5',
    'Sun–Mars L5': 'Sun–Mars_L4_and_L5',
};

// The pairs of bodies with a section of their own in the list, each
// anchored at '#<pair>_Lagrange_points'. Any other pair's points link to
// the top of the list.
const LAGRANGE_PAIRS_WITH_SECTIONS = new Set([
    'Sun–Earth',
    'Earth–Moon',
    'Sun–Venus',
    'Sun–Mars',
    'Sun–Ceres',
    'Sun–Jupiter',
    'Saturn–Tethys',
    'Saturn–Dione',
    'Sun–Uranus',
    'Sun–Neptune',
]);

// The link to `thing`'s Wikipedia article.
export function wikipediaUrl(thing: Thing): string {
    if (thing.kind === 'lagrangePoint') {
        const anchor = lagrangeSectionAnchor(thing);
        return (
            articleUrl(LAGRANGE_LIST_TITLE) +
            (anchor === undefined ? '' : `#${encodeURIComponent(anchor)}`)
        );
    }
    return articleUrl(
        WIKIPEDIA_TITLES[thing.id] ?? thing.wikipediaTitle ?? thing.name,
    );
}

function articleUrl(title: string): string {
    return WIKIPEDIA_BASE_URL + encodeURIComponent(title.replace(/ /g, '_'));
}

// The anchor of the list section that covers Lagrange point `point`: its
// own (see LAGRANGE_POINT_ANCHORS), else its pair's, else undefined.
function lagrangeSectionAnchor(point: Thing): string | undefined {
    const big = Thing.byID(point.parentID);
    const small = Thing.byID(point.lagrangeSmallParentID ?? '');
    if (!big || !small) {
        return undefined;
    }
    const pair = `${lagrangeListName(big)}–${lagrangeListName(small)}`;
    return (
        LAGRANGE_POINT_ANCHORS[`${pair} L${point.lagrangeNumber}`] ??
        (LAGRANGE_PAIRS_WITH_SECTIONS.has(pair)
            ? `${pair}_Lagrange_points`
            : undefined)
    );
}

// A body's name as the Lagrange points list writes it: the Sun and the
// Moon rather than this map's Sol and Luna.
function lagrangeListName(thing: Thing): string {
    if (thing.id === 'sol') {
        return 'Sun';
    }
    if (thing.id === 'luna') {
        return 'Moon';
    }
    return thing.name;
}
