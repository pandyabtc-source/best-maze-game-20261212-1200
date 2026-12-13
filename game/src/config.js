// Core constants, warm lantern palette, and level progression for Lantern Maze.

export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 600;
export const HUD_HEIGHT = 54;
export const FIXED_DT = 1 / 60;

export const TILE_SIZE = 44;
export const STEP_DURATION = 0.125;
export const BUMP_DURATION = 0.16;
export const TRAP_PENALTY_SECONDS = 4.0;
export const TRAP_FLASH_DURATION = 0.5;

export const LANTERN_RADIUS_TILES = 3.95;
export const CLICK_VISIBLE_RADIUS_TILES = 4.25;

export const STORAGE_KEY = 'lantern_maze_best_times_v1';

export const TILE = Object.freeze({
  WALL: 0,
  FLOOR: 1,
});

export const PALETTE = Object.freeze({
  bgDeep: '#090c14',
  bgVoid: '#070910',

  // Stone walls (deep blue-black with subtle warm-cool slate bevels)
  wallTop: '#161e31',
  wallTopAlt: '#1a2338',
  wallFace: '#0e1422',
  wallHighlight: '#273452',
  wallMortar: '#0b0f1a',

  // Corridor stone floors
  floorBase: '#252c3d',
  floorAlt: '#293144',
  floorGroove: '#1d2332',
  floorVisitedTint: 'rgba(255, 190, 100, 0.05)',

  // Warm amber lantern glow
  lanternCore: '#fff3c4',
  lanternAmber: '#ffb443',
  lanternWarm: '#ff8a24',
  lanternGlowInner: 'rgba(255, 198, 102, 0.24)',
  lanternGlowOuter: 'rgba(255, 130, 35, 0.0)',

  // Player (lantern-bearer)
  cloakOuter: '#3c4c6e',
  cloakTrim: '#d99a44',
  hoodLight: '#54688f',

  // Gems (vivid teal)
  gemBright: '#8cfcf0',
  gemMid: '#24dfd0',
  gemDeep: '#0f8c8a',
  gemGlow: 'rgba(42, 232, 214, 0.35)',

  // Keys & locked doors (warm brass / gold)
  keyBright: '#fff1a8',
  keyGold: '#f7c143',
  keyShade: '#a66e1a',
  doorWood: '#633d20',
  doorFrame: '#8f5b2c',
  doorIron: '#363d4f',
  doorKeyhole: '#ffd569',
  doorOpenFrame: '#4a3d31',

  // Traps (crimson floor runes)
  trapRing: '#8c2832',
  trapCore: '#e84855',
  trapGlow: 'rgba(232, 72, 85, 0.32)',
  trapSpent: '#44262b',

  // Exit gate (luminous green-gold)
  exitBright: '#e8ff9c',
  exitMid: '#68eb82',
  exitDeep: '#1f7a4c',
  exitGlow: 'rgba(116, 245, 138, 0.38)',

  // UI & HUD
  hudBg: 'rgba(11, 15, 25, 0.94)',
  hudBorder: 'rgba(255, 184, 77, 0.24)',
  panelBg: 'rgba(12, 16, 27, 0.92)',
  panelBorder: 'rgba(255, 184, 77, 0.42)',
  textPrimary: '#f6efe2',
  textMuted: '#a4b0c7',
  textAccent: '#ffc25c',
  textTeal: '#4be8da',
  textGreen: '#86f598',
  textDanger: '#ff6b72',

  // Minimap
  mapBg: 'rgba(8, 11, 19, 0.88)',
  mapBorder: 'rgba(255, 184, 77, 0.36)',
  mapVisited: '#3c4b68',
  mapVisitedStart: '#6379a3',
  mapPlayer: '#ffc454',
});

export function getLevelConfig(level) {
  const n = Math.max(1, Math.floor(level));
  const roomCols = Math.min(17, 7 + (n - 1) * 2);
  const roomRows = Math.min(11, 5 + (n - 1));
  const gemCount = Math.min(18, 5 + (n - 1) * 2);
  const trapCount = Math.min(14, 3 + (n - 1) * 2);
  const shortcutDoors = Math.min(3, 1 + Math.floor((n - 1) / 2));

  return {
    level: n,
    roomCols,
    roomRows,
    cols: roomCols * 2 + 1,
    rows: roomRows * 2 + 1,
    gemCount,
    trapCount,
    mainDoors: 1,
    shortcutDoors,
  };
}
