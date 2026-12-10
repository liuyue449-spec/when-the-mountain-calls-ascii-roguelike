// When the Mountain Calls — configuration.
// One place for every number the rest of the game shares: the canvas grid,
// the world layout (nine regions in a 3 x 3 pass), colours and balance.
export const CELL = 16; // pixels per ASCII cell
export const COLS = 80; // canvas is 80 x 45 cells = 1280 x 720
export const ROWS = 45;
export const MAP_W = 58; // world map columns (left of the side panel)
export const MAP_H = 40; // world map rows
export const PANEL_X = 58; // first column of the side panel

// Regions are numbered 1..9 row-major from the top-left:
//   1 2 3
//   4 5 6
//   7 8 9
// The trailhead is region 7 (bottom-left); the summit shrine is region 3 (top-right).
export const REGION_W = 18;
export const REGION_H = 12;
export const TRAILHEAD_REGION = 7;
export const SUMMIT_REGION = 3;
export const CLUE_REGION = 5;

// Terrain glyphs.
export const T = {
  ROCK: '#',
  FLOOR: '.',
  SCREE: ',',
  PINE: '^',
  SNOW: '*',
  ICE: '=',
  CHASM: '~',
  STREAM: '"',
  SHRINE: 'n',
  DOOR: '+',
};

// Passable terrain and what it costs to step on without the right gear.
export const GEAR = {
  CRAMPONS: 'crampons',
  ROPE: 'rope',
  LANTERN: 'lantern',
  CLOAK: 'cloak',
  MEAT: 'dried meat',
  RATION: 'ration',
  HERB: 'herb',
};

export const GEAR_GLYPH = {
  [GEAR.CRAMPONS]: 'c',
  [GEAR.ROPE]: 'r',
  [GEAR.LANTERN]: 'l',
  [GEAR.CLOAK]: 'C',
  [GEAR.MEAT]: 'm',
  [GEAR.RATION]: 'f',
  [GEAR.HERB]: 'h',
};

// Colours for the ASCII renderer.
export const COLORS = {
  bg: '#0d1117',
  panelBg: '#11161d',
  panelLine: '#2b3542',
  text: '#d7dde6',
  dim: '#7d8aa0',
  bright: '#f5d76e',
  title: '#ffd97a',
  rock: '#4a5568',
  floor: '#8a94a6',
  scree: '#6b7686',
  pine: '#3f9e4d',
  snow: '#c8d6e5',
  ice: '#7fd4e8',
  chasm: '#3b6ea5',
  stream: '#4aa3c7',
  shrine: '#e8b34b',
  door: '#a9803e',
  player: '#ffd94d',
  goat: '#c9b18a',
  wolf: '#9aa7b8',
  wraith: '#b8a7e8',
  troll: '#c07a4a',
  beast: '#e85d4a',
  item: '#7fe08a',
  relic: '#ffd94d',
  hp: '#e85d5d',
  hpOk: '#5dc46a',
  danger: '#ff6b5e',
  choice: '#ffd97a',
};

export const PLAYER_MAX_HP = 20;
export const PLAYER_ATTACK = [3, 5]; // damage range, inclusive
export const START_TURNS_FOOD = 0; // no hunger clock: the mountain is the clock

// Enemy definitions: glyph, name, hp, attack range, speed (moves every N turns), xp-less.
export const ENEMIES = {
  goat: { glyph: 'g', name: 'mountain goat', hp: 4, atk: [1, 2], speed: 2, color: COLORS.goat },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 6, atk: [1, 2], speed: 1, color: COLORS.wolf },
  wraith: { glyph: 'W', name: 'snow wraith', hp: 8, atk: [2, 3], speed: 1, color: COLORS.wraith },
  troll: { glyph: 'T', name: 'rock troll', hp: 12, atk: [2, 4], speed: 2, color: COLORS.troll },
  beast: { glyph: 'B', name: 'Stone Beast', hp: 16, atk: [3, 5], speed: 1, color: COLORS.beast },
};

export const REGION_NAMES = {
  1: 'Low Pines',
  2: 'Goat Meadow',
  3: 'Summit Shrine',
  4: 'Old Quarry',
  5: "The Mountain's Heart",
  6: 'Blizzard Field',
  7: 'Trailhead',
  8: 'Scree Slope',
  9: 'Frozen Tarn',
};

export const QUESTS = {
  relic: {
    id: 'relic',
    name: 'Recover the Relic',
    short: 'Bring the Sunken Relic down from the Summit Shrine.',
    objective: 'Take the Sunken Relic from the shrine in region 3, then walk back to the trailhead.',
  },
  curse: {
    id: 'curse',
    name: 'Break the Curse',
    short: 'Shatter the three curse-stones, then come home.',
    objective: 'Shatter the three curse-stones (regions 2, 6 and 8), then walk back to the trailhead.',
  },
  beast: {
    id: 'beast',
    name: 'Drive Out the Beast',
    short: 'Slay the Stone Beast at the summit, then come home.',
    objective: 'Slay the Stone Beast in region 3, then walk back to the trailhead.',
  },
};
