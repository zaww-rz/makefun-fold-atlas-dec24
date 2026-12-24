// FOLD ATLAS world data: 12 districts x 24 landmarks = 288 landmarks,
// each landmark curates 16 onward delivery routes = 4,608 real routes.
export const DISTRICT_SIZE = 920;
export const GRID_COLS = 4;
export const GRID_ROWS = 3;
export const WORLD_W = DISTRICT_SIZE * GRID_COLS;
export const WORLD_H = DISTRICT_SIZE * GRID_ROWS;
export const LANDMARKS_PER_DISTRICT = 24;
export const ROUTES_PER_LANDMARK = 16;

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const DISTRICT_DEFS = [
  ['Ember Quay', 'harbor', '#e8b06a', '#c96f3f', '#2e7fa8'],
  ['Verdant Steps', 'garden', '#8fce6e', '#4e9a4e', '#2f7d5b'],
  ['Neon Bazaar', 'neon', '#5b4a8a', '#d94f8e', '#27c2c2'],
  ['Frostfall Row', 'snow', '#dfeaf2', '#9fc3dd', '#5b84a8'],
  ['Sunbaked Mesa', 'desert', '#ecc27a', '#c98a45', '#a85f2e'],
  ['Clockwork Heights', 'brass', '#c9a86a', '#8a6a35', '#546e7a'],
  ['Coral Terraces', 'coral', '#f2a48a', '#d96a6a', '#2e9a9a'],
  ['Mistwood Hollow', 'forest', '#6fae7d', '#3d7350', '#274e3d'],
  ['Lantern Canal', 'canal', '#7fb2c9', '#3f7d9e', '#e8a13c'],
  ['Obsidian Yards', 'obsidian', '#6a6f8a', '#3d405c', '#c94f6d'],
  ['Golden Orchards', 'orchard', '#b5d97a', '#7fae3f', '#d98a2e'],
  ['Starfall Observatory', 'astral', '#4a5a9e', '#2e3a6e', '#e8c95a'],
];

const LANDMARK_KINDS = [
  ['Clock Tower', 'tower'], ['Grand Market', 'market'], ['Sky Pier', 'pier'],
  ['Old Library', 'library'], ['Ferry Gate', 'gate'], ['Windmill', 'windmill'],
  ['Observatory', 'dome'], ['Bath House', 'bath'], ['Train Depot', 'depot'],
  ['Lighthouse', 'lighthouse'], ['Botanical Hall', 'glasshouse'], ['Post Office', 'post'],
  ['Theatre', 'theatre'], ['Aqueduct', 'arch'], ['Fire Station', 'station'],
  ['Night Market', 'market'], ['Water Tower', 'tower'], ['Museum', 'museum'],
  ['Harbor Crane', 'crane'], ['Tea House', 'teahouse'], ['Forge', 'forge'],
  ['Chapel', 'chapel'], ['Airship Dock', 'dock'], ['Grand Hotel', 'hotel'],
];
const NAME_PREFIX = ['Amber', 'Velvet', 'Copper', 'Juniper', 'Marble', 'Saffron', 'Cobalt', 'Willow',
  'Ember', 'Pearl', 'Onyx', 'Cedar', 'Coral', 'Ivory', 'Bronze', 'Misty', 'Golden', 'Scarlet',
  'Azure', 'Hazel', 'Quartz', 'Rowan', 'Tidal', 'Solar'];

export function districtOrigin(index) {
  return { x: (index % GRID_COLS) * DISTRICT_SIZE, y: Math.floor(index / GRID_COLS) * DISTRICT_SIZE };
}
export function districtAt(x, y) {
  const c = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / DISTRICT_SIZE)));
  const r = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / DISTRICT_SIZE)));
  return r * GRID_COLS + c;
}

export function buildWorld(seed = 20261224) {
  const rng = makeRng(seed);
  const districts = DISTRICT_DEFS.map((d, i) => {
    const o = districtOrigin(i);
    return { index: i, name: d[0], biome: d[1], ground: d[2], accent: d[3], roof: d[4], x: o.x, y: o.y, size: DISTRICT_SIZE };
  });
  const landmarks = [];
  for (const dist of districts) {
    for (let k = 0; k < LANDMARKS_PER_DISTRICT; k++) {
      // 6x4 lattice with seeded jitter: every landmark is findable, never stacked.
      const gx = k % 6, gy = Math.floor(k / 6);
      const x = dist.x + 95 + gx * 148 + (rng() - 0.5) * 56;
      const y = dist.y + 115 + gy * 215 + (rng() - 0.5) * 70;
      const kind = LANDMARK_KINDS[k];
      landmarks.push({
        id: landmarks.length, district: dist.index, kind: kind[1],
        name: `${NAME_PREFIX[k]} ${kind[0]}`, short: kind[0],
        x: Math.round(x), y: Math.round(y), seed: Math.floor(rng() * 1e9),
      });
    }
  }
  // Route catalog: each landmark -> 16 seeded landmarks in OTHER districts.
  const routes = [];
  const routeRng = makeRng(seed ^ 0x9e3779b9);
  for (const from of landmarks) {
    const picked = new Set();
    while (picked.size < ROUTES_PER_LANDMARK) {
      const to = landmarks[Math.floor(routeRng() * landmarks.length)];
      if (to.district === from.district || picked.has(to.id)) continue;
      picked.add(to.id);
      routes.push({ from: from.id, to: to.id, id: routes.length });
    }
  }
  // Buildings: seeded blocks per district, kept off the landmark lattice centres.
  const buildings = [];
  for (const dist of districts) {
    const brng = makeRng(seed + dist.index * 7919);
    for (let i = 0; i < 120; i++) {
      const bx = dist.x + 40 + brng() * (DISTRICT_SIZE - 150);
      const by = dist.y + 40 + brng() * (DISTRICT_SIZE - 150);
      if (landmarks.some(l => l.district === dist.index && Math.abs(l.x - bx) < 60 && Math.abs(l.y - by) < 60)) continue;
      buildings.push({
        district: dist.index, x: bx, y: by,
        w: 44 + brng() * 62, h: 38 + brng() * 54, tall: 14 + brng() * 46,
        tone: brng(), seed: Math.floor(brng() * 1e9),
      });
    }
  }
  // Trees / props scattered by biome.
  const props = [];
  for (const dist of districts) {
    const prng = makeRng(seed + dist.index * 104729);
    for (let i = 0; i < 90; i++) {
      props.push({ district: dist.index, x: dist.x + prng() * DISTRICT_SIZE, y: dist.y + prng() * DISTRICT_SIZE, s: 0.7 + prng() * 0.9, tone: prng() });
    }
  }
  return { seed, districts, landmarks, routes, buildings, props };
}

export function routesFrom(world, landmarkId) {
  return world.routes.filter(r => r.from === landmarkId);
}
export function worldCounts(world) {
  return {
    districts: world.districts.length,
    landmarks: world.landmarks.length,
    routes: world.routes.length,
    buildings: world.buildings.length,
  };
}
