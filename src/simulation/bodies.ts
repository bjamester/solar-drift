export type CelestialBody = {
  id: string;
  name: string;
  radiusKm: number;
  mu: number;
  orbitAU: number;
  periodDays: number;
  phase: number;
  color: string;
  texture: string;
  kind: 'rocky' | 'earth' | 'gas' | 'ice' | 'moon' | 'station';
  visualScale?: number;
  ring?: boolean;
  atmosphere?: boolean;
  parentId?: string;
  orbitRadiusKm?: number;
  orbitInclinationRad?: number;
  verticalAmplitudeKm?: number;
  verticalFrequency?: number;
  approachDistanceKm?: number;
};

const DEFAULT_VISUAL_SCALE = 3;
const MINIMUM_VISUAL_RADIUS_KM = 8_500;
const MINIMUM_MOON_VISUAL_RADIUS_KM = 4_500;

export function getVisualRadiusKm(body: CelestialBody): number {
  if (body.kind === 'station') return body.radiusKm;
  const minimumRadiusKm = body.kind === 'moon' ? MINIMUM_MOON_VISUAL_RADIUS_KM : MINIMUM_VISUAL_RADIUS_KM;
  return Math.max(body.radiusKm * (body.visualScale ?? DEFAULT_VISUAL_SCALE), minimumRadiusKm);
}

export type SatelliteBody = CelestialBody & {
  parentId: string;
  orbitRadiusKm: number;
};

export const PLANETS: CelestialBody[] = [
  { id: 'mercury', name: 'Merkúr', radiusKm: 2439.7, mu: 2.2032e4, orbitAU: 0.387, periodDays: 87.97, phase: 0.8, color: '#b3a79b', texture: 'mercury', kind: 'rocky' },
  { id: 'venus', name: 'Vénusz', radiusKm: 6051.8, mu: 3.2486e5, orbitAU: 0.723, periodDays: 224.7, phase: 2.1, color: '#e8b56b', texture: 'venus', kind: 'rocky', atmosphere: true },
  { id: 'earth', name: 'Föld', radiusKm: 6371, mu: 3.986e5, orbitAU: 1, periodDays: 365.256, phase: 0, color: '#4c91c9', texture: 'earth', kind: 'earth', atmosphere: true },
  { id: 'mars', name: 'Mars', radiusKm: 3389.5, mu: 4.2828e4, orbitAU: 1.524, periodDays: 686.98, phase: 1.45, color: '#d46b46', texture: 'mars', kind: 'rocky' },
  { id: 'jupiter', name: 'Jupiter', radiusKm: 69911, mu: 1.2669e8, orbitAU: 5.203, periodDays: 4332.6, phase: 2.9, color: '#d8ae83', texture: 'jupiter', kind: 'gas', visualScale: 1.25 },
  { id: 'saturn', name: 'Szaturnusz', radiusKm: 58232, mu: 3.7931e7, orbitAU: 9.537, periodDays: 10759, phase: 4.4, color: '#dfc99a', texture: 'saturn', kind: 'gas', visualScale: 1.25, ring: true },
  { id: 'uranus', name: 'Uránusz', radiusKm: 25362, mu: 5.7939e6, orbitAU: 19.191, periodDays: 30687, phase: 5.5, color: '#91d7dc', texture: 'uranus', kind: 'ice', ring: true },
  { id: 'neptune', name: 'Neptunusz', radiusKm: 24622, mu: 6.8365e6, orbitAU: 30.07, periodDays: 60190, phase: 3.7, color: '#4778dc', texture: 'neptune', kind: 'ice' },
];

export const MOON: SatelliteBody = {
  id: 'moon',
  name: 'Hold',
  radiusKm: 1737.4,
  mu: 4.9049e3,
  orbitAU: 1,
  periodDays: 27.322,
  phase: 0.7,
  color: '#aeb4c2',
  texture: 'moon',
  kind: 'moon',
  parentId: 'earth',
  orbitRadiusKm: 384_400,
  verticalAmplitudeKm: 18_000,
  verticalFrequency: 0.44,
};

export const JUPITER_MOONS: SatelliteBody[] = [
  {
    id: 'io',
    name: 'Io',
    radiusKm: 1821.6,
    mu: 5.9599e3,
    orbitAU: 5.203,
    periodDays: 1.769137786,
    phase: 1.2,
    color: '#e5c55d',
    texture: 'io',
    kind: 'moon',
    parentId: 'jupiter',
    orbitRadiusKm: 421_700,
  },
  {
    id: 'europa',
    name: 'Európa',
    radiusKm: 1560.8,
    mu: 3.2027e3,
    orbitAU: 5.203,
    periodDays: 3.551181,
    phase: 2.5,
    color: '#d8d0bc',
    texture: 'europa',
    kind: 'moon',
    parentId: 'jupiter',
    orbitRadiusKm: 671_100,
  },
  {
    id: 'ganymede',
    name: 'Ganümédész',
    radiusKm: 2634.1,
    mu: 9.8878e3,
    orbitAU: 5.203,
    periodDays: 7.154553,
    phase: 0.4,
    color: '#a9a69c',
    texture: 'ganymede',
    kind: 'moon',
    parentId: 'jupiter',
    orbitRadiusKm: 1_070_400,
  },
  {
    id: 'callisto',
    name: 'Kallisztó',
    radiusKm: 2410.3,
    mu: 7.1793e3,
    orbitAU: 5.203,
    periodDays: 16.689018,
    phase: 4.1,
    color: '#77766f',
    texture: 'callisto',
    kind: 'moon',
    parentId: 'jupiter',
    orbitRadiusKm: 1_882_700,
  },
];

const EARTH = PLANETS.find((planet) => planet.id === 'earth')!;
const ISS_ALTITUDE_KM = 420;
// The altitude is scaled with the enlarged Earth; the period follows Kepler's law,
// so a ship can fly alongside the station under the simulated gravity.
const ISS_ORBIT_RADIUS_KM = getVisualRadiusKm(EARTH) + ISS_ALTITUDE_KM * (EARTH.visualScale ?? DEFAULT_VISUAL_SCALE);
const ISS_PERIOD_SECONDS = 2 * Math.PI * Math.sqrt(ISS_ORBIT_RADIUS_KM ** 3 / EARTH.mu);

export const ISS: SatelliteBody = {
  id: 'iss',
  name: 'ISS',
  radiusKm: 0.055,
  mu: 0,
  orbitAU: 1,
  periodDays: ISS_PERIOD_SECONDS / 86_400,
  phase: 2.2,
  color: '#d9dde4',
  texture: 'iss',
  kind: 'station',
  parentId: 'earth',
  orbitRadiusKm: ISS_ORBIT_RADIUS_KM,
  orbitInclinationRad: 51.64 * Math.PI / 180,
  approachDistanceKm: 0.3,
};

export const SATELLITES: SatelliteBody[] = [ISS, MOON, ...JUPITER_MOONS];
export const ALL_BODIES = [...PLANETS, ...SATELLITES];

export const TARGET_OBJECTS = [
  { id: 'sun', name: 'Nap', distanceFromSunAU: 0, parentId: null },
  ...ALL_BODIES.map(({ id, name, orbitAU, parentId }) => ({
    id,
    name,
    distanceFromSunAU: orbitAU,
    parentId: parentId ?? null,
  })),
].sort((a, b) => a.distanceFromSunAU - b.distanceFromSunAU);
