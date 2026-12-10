// When the Mountain Calls — the mountain itself.
// Builds one seeded pass: nine regions in a 3 x 3 grid, joined by passes,
// with terrain, gear, enemies and quest furniture placed by the seed.
// The whole world fits the map viewport (58 x 40), so it reads at a glance.
import { MAP_W, MAP_H, REGION_W, REGION_H, T, GEAR, GEAR_GLYPH } from './config.js';
import { int, pick, shuffle } from './rng.js';

const GAP = 2; // rock band between neighbouring regions

/** Region number (1..9) of a tile, or 0 when the tile is in a gap band. */
export function regionAt(x, y) {
  const col = Math.floor(x / (REGION_W + GAP));
  const row = Math.floor(y / (REGION_H + GAP));
  if (col < 0 || col > 2 || row < 0 || row > 2) return 0;
  const lx = x - col * (REGION_W + GAP);
  const ly = y - row * (REGION_H + GAP);
  if (lx >= REGION_W || ly >= REGION_H) return 0;
  return row * 3 + col + 1;
}

export function regionOrigin(region) {
  const col = (region - 1) % 3;
  const row = Math.floor((region - 1) / 3);
  return { x: col * (REGION_W + GAP), y: row * (REGION_H + GAP) };
}

export function regionCenter(region) {
  const o = regionOrigin(region);
  return { x: o.x + Math.floor(REGION_W / 2), y: o.y + Math.floor(REGION_H / 2) };
}

/** All floor-ish tiles of a region (for placement). */
function regionFloorTiles(map, region) {
  const o = regionOrigin(region);
  const out = [];
  for (let y = o.y + 1; y < o.y + REGION_H - 1; y += 1) {
    for (let x = o.x + 1; x < o.x + REGION_W - 1; x += 1) {
      const t = map.tiles[y][x];
      if (t === T.FLOOR || t === T.SCREE || t === T.SNOW) out.push({ x, y });
    }
  }
  return out;
}

function scatter(rng, map, region, glyph, count, floorOnly = true) {
  const tiles = shuffle(rng, regionFloorTiles(map, region));
  const placed = [];
  for (const tile of tiles) {
    if (placed.length >= count) break;
    if (floorOnly && map.tiles[tile.y][tile.x] !== T.FLOOR) continue;
    map.tiles[tile.y][tile.x] = glyph;
    placed.push(tile);
  }
  return placed;
}

export function buildMap(rng, questId) {
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) tiles.push(new Array(MAP_W).fill(T.ROCK));
  const map = { w: MAP_W, h: MAP_H, tiles, chasmTiles: [], iceTiles: [], blizzardRegion: 6 };

  // Carve the nine region interiors.
  for (let region = 1; region <= 9; region += 1) {
    const o = regionOrigin(region);
    for (let y = o.y + 1; y < o.y + REGION_H - 1; y += 1) {
      for (let x = o.x + 1; x < o.x + REGION_W - 1; x += 1) {
        tiles[y][x] = T.FLOOR;
      }
    }
  }

  // Passes between neighbours: one gap in the middle of each shared edge.
  // A pass is four tiles: both regions' border tiles plus the two gap tiles.
  // Horizontal neighbours: regions (1,2) (2,3) (4,5) (5,6) (7,8) (8,9).
  const hPairs = [[1, 2], [2, 3], [4, 5], [5, 6], [7, 8], [8, 9]];
  for (const [a, b] of hPairs) {
    const oa = regionOrigin(a);
    const y = oa.y + Math.floor(REGION_H / 2);
    const x0 = oa.x + REGION_W; // first gap column
    tiles[y][x0 - 1] = T.DOOR;
    tiles[y][x0] = T.DOOR;
    tiles[y][x0 + 1] = T.DOOR;
    tiles[y][x0 + 2] = T.DOOR;
  }
  // Vertical neighbours: regions (1,4) (2,5) (3,6) (4,7) (5,8) (6,9).
  const vPairs = [[1, 4], [2, 5], [3, 6], [4, 7], [5, 8], [6, 9]];
  for (const [a, b] of vPairs) {
    const oa = regionOrigin(a);
    const x = oa.x + Math.floor(REGION_W / 2);
    const y0 = oa.y + REGION_H;
    tiles[y0 - 1][x] = T.DOOR;
    tiles[y0][x] = T.DOOR;
    tiles[y0 + 1][x] = T.DOOR;
    tiles[y0 + 2][x] = T.DOOR;
  }

  // The pass from region 2 to region 3 crosses a chasm: one tile of it is
  // open air. Only a rope lets you step across.
  {
    const o2 = regionOrigin(2);
    const y = o2.y + Math.floor(REGION_H / 2);
    const x = o2.x + REGION_W; // first gap column of the 2->3 pass
    tiles[y][x] = T.CHASM;
    map.chasmTiles.push({ x, y });
  }

  // Terrain character per region.
  scatter(rng, map, 1, T.PINE, 14);
  scatter(rng, map, 2, T.PINE, 8);
  scatter(rng, map, 2, T.SCREE, 6);
  scatter(rng, map, 8, T.SCREE, 16);
  scatter(rng, map, 8, T.PINE, 4);
  scatter(rng, map, 4, T.ROCK, 0); // quarry keeps its floor bare
  scatter(rng, map, 6, T.SNOW, 22);
  scatter(rng, map, 9, T.SNOW, 18);
  scatter(rng, map, 3, T.SNOW, 14);
  scatter(rng, map, 5, T.PINE, 6);
  scatter(rng, map, 7, T.PINE, 8);
  // A stream cuts through the meadow and the tarn.
  scatter(rng, map, 2, T.STREAM, 5);
  scatter(rng, map, 9, T.STREAM, 5);
  // Ice fields: the Frozen Tarn and the Blizzard Field. Ice without
  // crampons is a fall waiting to happen.
  const ice9 = scatter(rng, map, 9, T.ICE, 12);
  const ice6 = scatter(rng, map, 6, T.ICE, 10);
  map.iceTiles = [...ice9, ...ice6];
  // The Old Quarry keeps a few standing stones.
  scatter(rng, map, 4, T.ROCK, 5);

  // ---- Furniture and placement ----
  const items = []; // {x, y, kind, glyph, name, taken}
  const enemies = []; // {x, y, type, hp, ...}
  const features = {}; // named points of interest

  function placeInRegion(region, count, fn) {
    const spots = shuffle(rng, regionFloorTiles(map, region));
    let placed = 0;
    for (const s of spots) {
      if (placed >= count) break;
      if (items.some((i) => i.x === s.x && i.y === s.y)) continue;
      if (enemies.some((e) => e.x === s.x && e.y === s.y)) continue;
      fn(s);
      placed += 1;
    }
    return placed;
  }

  function dropItem(x, y, kind) {
    items.push({ x, y, kind, glyph: GEAR_GLYPH[kind], name: kind, taken: false });
  }

  // Gear: each piece sits before the danger it answers.
  placeInRegion(4, 1, (s) => dropItem(s.x, s.y, GEAR.ROPE)); // rope before the chasm
  placeInRegion(8, 1, (s) => dropItem(s.x, s.y, GEAR.CRAMPONS)); // crampons before the ice
  placeInRegion(5, 1, (s) => dropItem(s.x, s.y, GEAR.LANTERN)); // lantern at the mountain's heart
  placeInRegion(1, 1, (s) => dropItem(s.x, s.y, GEAR.CLOAK)); // cloak before the blizzard
  placeInRegion(2, 1, (s) => dropItem(s.x, s.y, GEAR.MEAT)); // meat for the wolves
  placeInRegion(7, 2, (s) => dropItem(s.x, s.y, GEAR.RATION));
  placeInRegion(2, 1, (s) => dropItem(s.x, s.y, GEAR.HERB));
  placeInRegion(5, 1, (s) => dropItem(s.x, s.y, GEAR.HERB));
  placeInRegion(8, 1, (s) => dropItem(s.x, s.y, GEAR.RATION));
  placeInRegion(6, 1, (s) => dropItem(s.x, s.y, GEAR.HERB));
  placeInRegion(4, 1, (s) => dropItem(s.x, s.y, GEAR.HERB));

  // The clue tablet stands at the heart of the mountain (region 5).
  {
    const c = regionCenter(5);
    map.tiles[c.y][c.x] = T.SHRINE;
    features.clue = { x: c.x, y: c.y, kind: 'clue' };
  }
  // The summit shrine (region 3) holds the quest's end.
  {
    const c = regionCenter(3);
    map.tiles[c.y][c.x] = T.SHRINE;
    features.shrine = { x: c.x, y: c.y, kind: 'shrine' };
  }
  // The trailhead marker (region 7): where every run starts and must end.
  {
    const o = regionOrigin(7);
    const tx = o.x + Math.floor(REGION_W / 2);
    const ty = o.y + REGION_H - 2;
    features.trailhead = { x: tx, y: ty, kind: 'trailhead' };
  }

  // Quest furniture.
  if (questId === 'relic') {
    features.relic = { x: features.shrine.x, y: features.shrine.y - 1, kind: 'relic' };
  } else if (questId === 'curse') {
    features.curseStones = [];
    for (const region of [2, 6, 8]) {
      placeInRegion(region, 1, (s) => {
        features.curseStones.push({ x: s.x, y: s.y, kind: 'curse-stone', broken: false });
      });
    }
  } else if (questId === 'beast') {
    const c = regionCenter(3);
    enemies.push({ x: c.x, y: c.y + 2, type: 'beast', hp: 16, name: 'Stone Beast' });
  }

  // Enemies, placed away from the trailhead so the first steps are safe.
  function dropEnemy(region, type, count) {
    placeInRegion(region, count, (s) => {
      const hp = { goat: 4, wolf: 6, wraith: 8, troll: 12, beast: 16 }[type];
      enemies.push({ x: s.x, y: s.y, type, hp, name: type });
    });
  }
  dropEnemy(2, 'goat', 3);
  dropEnemy(8, 'goat', 2);
  dropEnemy(2, 'wolf', 2);
  dropEnemy(5, 'wolf', 2);
  dropEnemy(6, 'wolf', 1);
  dropEnemy(4, 'troll', 1);
  dropEnemy(9, 'wolf', 1);
  dropEnemy(1, 'goat', 1);

  map.items = items;
  map.enemies = enemies;
  map.features = features;
  return map;
}

/** Flood fill from (x, y) over tiles passable with a rope (chasm counts). */
export function reachable(map, x, y) {
  const seen = new Set();
  const stack = [[x, y]];
  const key = (px, py) => `${px},${py}`;
  const passable = (t) => t !== T.ROCK;
  while (stack.length > 0) {
    const [cx, cy] = stack.pop();
    if (cx < 0 || cy < 0 || cx >= map.w || cy >= map.h) continue;
    if (seen.has(key(cx, cy))) continue;
    if (!passable(map.tiles[cy][cx])) continue;
    seen.add(key(cx, cy));
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return seen;
}
