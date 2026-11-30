// Helpers shared by the scripts that fetch orbits from JPL Horizons
// (fetchMoons.mjs, fetchSmallBodies.mjs).

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';

// SIMPLE_ORBIT_EPOCH in thing.ts (2026-11-05), as a TDB Julian day.
export const EPOCH_JD = '2461349.5';

// km^3 kg^-1 s^-2, for mass = GM / G.
const G = 6.6743e-20;

export async function fetchWithRetries(url, options) {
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

export async function horizons(params) {
    const query = new URLSearchParams({ format: 'json', ...params });
    return (await fetchWithRetries(`${API}?${query}`)).result;
}

// A Horizons lookup of `command`'s osculating elements at EPOCH_JD,
// relative to `center`, in the ecliptic-of-J2000 frame - the frame of every
// orbit in thing.ts. Returns { text, orbit }: Horizons' whole reply (whose
// header has the body's physical data), and the orbit as Thing fields, or
// undefined if Horizons has no elements for it at EPOCH_JD.
export async function fetchElements(command, center) {
    const text = await horizons({
        COMMAND: `'${command}'`,
        OBJ_DATA: 'YES',
        MAKE_EPHEM: 'YES',
        EPHEM_TYPE: 'ELEMENTS',
        CENTER: `'${center}'`,
        REF_PLANE: 'ECLIPTIC',
        REF_SYSTEM: 'J2000',
        OUT_UNITS: 'AU-D',
        CSV_FORMAT: 'YES',
        TLIST: `'${EPOCH_JD}'`,
    });
    const row = text.match(/\$\$SOE\s*([^\n]*)/)?.[1];
    return { text, orbit: row ? orbitFromRow(row) : undefined };
}

// One CSV row of Horizons elements -> Thing orbit fields. Columns: JDTDB,
// date, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR. An orbit that isn't
// closed (eccentricity 1 or more) has no period: orbitalPeriodDays is NaN.
function orbitFromRow(row) {
    const cells = row.split(',').map((cell) => cell.trim());
    // Past 90 degrees, the orbit runs clockwise seen from ecliptic north -
    // see Thing.retrograde for these longitudes' convention.
    const retrograde = +cells[4] > 90;
    const sign = retrograde ? -1 : 1;
    const node = +cells[5];
    const argument = +cells[6];
    const meanAnomaly = +cells[9];
    return {
        orbitalPeriodDays: round(+cells[13], 8),
        semiMajorAxisAu: round(+cells[11], 8),
        eccentricity: round(+cells[2], 6),
        periapsisLongitudeDeg: round(wrapDegrees(node + sign * argument), 6),
        epochAngleDeg: round(
            wrapDegrees(node + sign * (argument + meanAnomaly)),
            6,
        ),
        ...(retrograde ? { retrograde: true } : {}),
    };
}

// GM / G, from the header of a Horizons lookup: 'GM (km^3/s^2) = 0.00047574'
// or 'GM= 0.12' - but not from a range like 'GM= 9.56 - 29.7', or a GM of 0
// or 'n.a.'.
export function mass(text) {
    const gm =
        text.match(/GM \(km\^3\/s\^2\)\s*=\s*([\d.]+(?:[Ee][+-]?\d+)?)/)?.[1] ??
        // (The lookahead stops a backtrack to '9.5' in that range.)
        text.match(/\bGM=\s*([\d.]+(?:[Ee][+-]?\d+)?)(?![\d.Ee]|\s*-)/)?.[1];
    return gm !== undefined && +gm > 0 ? round(+gm / G, 3) : undefined;
}

export function wrapDegrees(degrees) {
    return ((degrees % 360) + 360) % 360;
}

export function round(value, significantDigits) {
    return Number(value.toPrecision(significantDigits));
}
