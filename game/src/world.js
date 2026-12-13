// Maze generation, level entities, pathfinding, movement, and game state.

import {
  BUMP_DURATION,
  CLICK_VISIBLE_RADIUS_TILES,
  HUD_HEIGHT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  STEP_DURATION,
  STORAGE_KEY,
  TILE,
  TILE_SIZE,
  TRAP_FLASH_DURATION,
  TRAP_PENALTY_SECONDS,
  getLevelConfig,
} from './config.js';
import { createRng, deriveLevelSeed, normalizeSeed } from './random.js';

const CARDINALS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

export function cellIndex(cols, col, row) {
  return row * cols + col;
}

export function loadBestTimes() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        clean[String(k)] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveBestTime(level, seconds) {
  const times = loadBestTimes();
  const key = String(level);
  const prev = times[key];
  const isNewBest = prev === undefined || seconds < prev;
  if (isNewBest) {
    times[key] = Number(seconds.toFixed(2));
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(times));
      } catch {
        // Ignore storage write restrictions in sandboxed/private modes.
      }
    }
  }
  return { bestTimes: times, isNewBest, bestTime: times[key] };
}

function bfsDistances(grid, cols, rows, startCol, startRow, blockedSet = null) {
  const size = cols * rows;
  const dist = new Int32Array(size).fill(-1);
  const parent = new Int32Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;

  const startIdx = cellIndex(cols, startCol, startRow);
  dist[startIdx] = 0;
  queue[tail++] = startIdx;

  while (head < tail) {
    const cur = queue[head++];
    const cc = cur % cols;
    const cr = (cur - cc) / cols;
    const nextDist = dist[cur] + 1;

    for (let i = 0; i < 4; i += 1) {
      const nc = cc + CARDINALS[i].dx;
      const nr = cr + CARDINALS[i].dy;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const nIdx = cellIndex(cols, nc, nr);
      if (dist[nIdx] !== -1) continue;
      if (grid[nIdx] !== TILE.FLOOR) continue;
      if (blockedSet && blockedSet.has(nIdx)) continue;
      dist[nIdx] = nextDist;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  return { dist, parent };
}

function reconstructPath(cols, parent, startIdx, endIdx) {
  const path = [];
  let cur = endIdx;
  while (cur !== -1 && cur !== startIdx) {
    const col = cur % cols;
    const row = (cur - col) / cols;
    path.push({ col, row, idx: cur });
    cur = parent[cur];
  }
  if (cur !== startIdx) return null;
  const sc = startIdx % cols;
  const sr = (startIdx - sc) / cols;
  path.push({ col: sc, row: sr, idx: startIdx });
  path.reverse();
  return path;
}

function countOpenNeighbors(grid, cols, rows, col, row) {
  let count = 0;
  for (let i = 0; i < 4; i += 1) {
    const nc = col + CARDINALS[i].dx;
    const nr = row + CARDINALS[i].dy;
    if (nc >= 0 && nr >= 0 && nc < cols && nr < rows && grid[cellIndex(cols, nc, nr)] === TILE.FLOOR) {
      count += 1;
    }
  }
  return count;
}

function isDoorwayCorridor(grid, cols, rows, col, row) {
  if (col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2) return null;
  const up = grid[cellIndex(cols, col, row - 1)] === TILE.FLOOR;
  const down = grid[cellIndex(cols, col, row + 1)] === TILE.FLOOR;
  const left = grid[cellIndex(cols, col - 1, row)] === TILE.FLOOR;
  const right = grid[cellIndex(cols, col + 1, row)] === TILE.FLOOR;

  if (left && right && !up && !down) return 'vertical';
  if (up && down && !left && !right) return 'horizontal';
  return null;
}

export function generateMazeLayout(level, rng) {
  const cfg = getLevelConfig(level);
  const { cols, rows, roomCols, roomRows } = cfg;
  const grid = new Uint8Array(cols * rows); // defaults to TILE.WALL (0)

  // Step 1: Iterative recursive backtracker carving a spanning tree of rooms.
  const visitedRooms = new Uint8Array(roomCols * roomRows);
  const stack = [{ rx: 0, ry: 0 }];
  visitedRooms[0] = 1;
  grid[cellIndex(cols, 1, 1)] = TILE.FLOOR;

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const neighbors = [];

    for (let i = 0; i < 4; i += 1) {
      const nrx = top.rx + CARDINALS[i].dx;
      const nry = top.ry + CARDINALS[i].dy;
      if (nrx < 0 || nry < 0 || nrx >= roomCols || nry >= roomRows) continue;
      if (visitedRooms[nry * roomCols + nrx]) continue;
      neighbors.push({ rx: nrx, ry: nry, dx: CARDINALS[i].dx, dy: CARDINALS[i].dy });
    }

    if (neighbors.length === 0) {
      stack.pop();
      continue;
    }

    const chosen = rng.pick(neighbors);
    visitedRooms[chosen.ry * roomCols + chosen.rx] = 1;

    const wallCol = top.rx * 2 + 1 + chosen.dx;
    const wallRow = top.ry * 2 + 1 + chosen.dy;
    const roomCol = chosen.rx * 2 + 1;
    const roomRow = chosen.ry * 2 + 1;

    grid[cellIndex(cols, wallCol, wallRow)] = TILE.FLOOR;
    grid[cellIndex(cols, roomCol, roomRow)] = TILE.FLOOR;
    stack.push({ rx: chosen.rx, ry: chosen.ry });
  }

  // Step 2: Entrance at top-left room, exit at farthest room by BFS distance.
  const entrance = { col: 1, row: 1 };
  const entranceIdx = cellIndex(cols, entrance.col, entrance.row);
  const baseBfs = bfsDistances(grid, cols, rows, entrance.col, entrance.row);

  let exit = { col: cols - 2, row: rows - 2 };
  let bestScore = -1;
  for (let ry = 0; ry < roomRows; ry += 1) {
    for (let rx = 0; rx < roomCols; rx += 1) {
      const col = rx * 2 + 1;
      const row = ry * 2 + 1;
      const idx = cellIndex(cols, col, row);
      const d = baseBfs.dist[idx];
      if (d <= 0) continue;
      const score = d * 100 + (col + row);
      if (score > bestScore) {
        bestScore = score;
        exit = { col, row };
      }
    }
  }
  const exitIdx = cellIndex(cols, exit.col, exit.row);
  const mainPath = reconstructPath(cols, baseBfs.parent, entranceIdx, exitIdx) || [
    { col: entrance.col, row: entrance.row, idx: entranceIdx },
    { col: exit.col, row: exit.row, idx: exitIdx },
  ];
  const mainPathSet = new Set(mainPath.map((p) => p.idx));

  // Step 3: Place 1 main-path locked door to force a real key detour.
  const doors = [];
  const doorSet = new Set();

  if (cfg.mainDoors > 0 && mainPath.length >= 10) {
    const minPos = Math.floor(mainPath.length * 0.4);
    const maxPos = Math.floor(mainPath.length * 0.72);
    const candidates = [];

    for (let i = minPos; i <= maxPos; i += 1) {
      const cell = mainPath[i];
      if (cell.idx === entranceIdx || cell.idx === exitIdx) continue;
      const orientation = isDoorwayCorridor(grid, cols, rows, cell.col, cell.row);
      if (!orientation) continue;

      const blocked = new Set([cell.idx]);
      const preBfs = bfsDistances(grid, cols, rows, entrance.col, entrance.row, blocked);
      let offPathCount = 0;
      for (let idx = 0; idx < preBfs.dist.length; idx += 1) {
        if (preBfs.dist[idx] > 1 && !mainPathSet.has(idx)) {
          offPathCount += 1;
        }
      }
      if (offPathCount >= 3) {
        candidates.push({ cell, orientation, offPathCount });
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.offPathCount - a.offPathCount);
      const pickPool = candidates.slice(0, Math.min(3, candidates.length));
      const chosen = rng.pick(pickPool);
      doors.push({
        id: doors.length + 1,
        col: chosen.cell.col,
        row: chosen.cell.row,
        idx: chosen.cell.idx,
        orientation: chosen.orientation,
        kind: 'main',
        unlocked: false,
      });
      doorSet.add(chosen.cell.idx);
    }
  }

  // Step 4: Carve locked shortcut doors across interior walls separating distant passages.
  const shortcutCandidates = [];
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      const idx = cellIndex(cols, col, row);
      if (grid[idx] !== TILE.WALL) continue;

      const upFloor = grid[cellIndex(cols, col, row - 1)] === TILE.FLOOR;
      const downFloor = grid[cellIndex(cols, col, row + 1)] === TILE.FLOOR;
      const leftFloor = grid[cellIndex(cols, col - 1, row)] === TILE.FLOOR;
      const rightFloor = grid[cellIndex(cols, col + 1, row)] === TILE.FLOOR;

      let a = null;
      let b = null;
      let orientation = null;

      if (leftFloor && rightFloor && !upFloor && !downFloor) {
        a = { col: col - 1, row };
        b = { col: col + 1, row };
        orientation = 'vertical';
      } else if (upFloor && downFloor && !leftFloor && !rightFloor) {
        a = { col, row: row - 1 };
        b = { col, row: row + 1 };
        orientation = 'horizontal';
      } else {
        continue;
      }

      const aIdx = cellIndex(cols, a.col, a.row);
      const bIdx = cellIndex(cols, b.col, b.row);
      if (doorSet.has(aIdx) || doorSet.has(bIdx)) continue;

      const localBfs = bfsDistances(grid, cols, rows, a.col, a.row);
      const detourLen = localBfs.dist[bIdx];
      if (detourLen >= 6) {
        const savesExit = Math.abs(baseBfs.dist[aIdx] - baseBfs.dist[bIdx]);
        shortcutCandidates.push({
          col,
          row,
          idx,
          orientation,
          score: detourLen * 2 + savesExit * 3,
        });
      }
    }
  }

  shortcutCandidates.sort((a, b) => b.score - a.score);
  for (let i = 0; i < shortcutCandidates.length && doors.length < cfg.mainDoors + cfg.shortcutDoors; i += 1) {
    const cand = shortcutCandidates[i];
    // Avoid placing two doors directly adjacent to one another
    let nearOtherDoor = false;
    for (const d of doors) {
      if (Math.abs(d.col - cand.col) + Math.abs(d.row - cand.row) <= 2) {
        nearOtherDoor = true;
        break;
      }
    }
    if (nearOtherDoor) continue;

    grid[cand.idx] = TILE.FLOOR;
    doors.push({
      id: doors.length + 1,
      col: cand.col,
      row: cand.row,
      idx: cand.idx,
      orientation: cand.orientation,
      kind: 'shortcut',
      unlocked: false,
    });
    doorSet.add(cand.idx);
  }

  // Step 5: Compute R0 (all floor cells reachable from entrance with EVERY locked door closed).
  // Placing every key inside R0 guarantees all doors can be unlocked regardless of key spend order.
  const r0Bfs = bfsDistances(grid, cols, rows, entrance.col, entrance.row, doorSet);
  const occupied = new Set([entranceIdx, exitIdx, ...doorSet]);

  const r0Cells = [];
  for (let idx = 0; idx < grid.length; idx += 1) {
    if (r0Bfs.dist[idx] <= 1) continue;
    if (occupied.has(idx)) continue;
    const col = idx % cols;
    const row = (idx - col) / cols;
    const degree = countOpenNeighbors(grid, cols, rows, col, row);
    const onMain = mainPathSet.has(idx);
    r0Cells.push({
      col,
      row,
      idx,
      dist: r0Bfs.dist[idx],
      isDeadEnd: degree === 1,
      onMain,
    });
  }

  // Score key spots: strongly prefer dead-ends off the main path that require a genuine detour.
  r0Cells.sort((a, b) => {
    const scoreA = (a.isDeadEnd ? 500 : 0) + (!a.onMain ? 250 : 0) + a.dist * 10;
    const scoreB = (b.isDeadEnd ? 500 : 0) + (!b.onMain ? 250 : 0) + b.dist * 10;
    return scoreB - scoreA;
  });

  // Trim doors if a rare tiny layout somehow lacks enough spots in R0 for keys.
  while (doors.length > r0Cells.length) {
    const removed = doors.pop();
    doorSet.delete(removed.idx);
    occupied.delete(removed.idx);
  }

  const keys = [];
  for (let i = 0; i < doors.length; i += 1) {
    // Pick with slight spacing between keys so they live in distinct branches.
    let chosen = null;
    for (const cand of r0Cells) {
      if (occupied.has(cand.idx)) continue;
      let tooClose = false;
      for (const k of keys) {
        if (Math.abs(k.col - cand.col) + Math.abs(k.row - cand.row) <= 3) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        chosen = cand;
        break;
      }
    }
    if (!chosen) {
      chosen = r0Cells.find((c) => !occupied.has(c.idx));
    }
    if (chosen) {
      keys.push({
        id: keys.length + 1,
        col: chosen.col,
        row: chosen.row,
        idx: chosen.idx,
        collected: false,
      });
      occupied.add(chosen.idx);
    }
  }

  // Guarantee exact key/door parity.
  while (doors.length > keys.length) {
    const removed = doors.pop();
    doorSet.delete(removed.idx);
    occupied.delete(removed.idx);
  }

  // Step 6: Place glowing teal gems (at least 1 early in R0, rest across dead-ends & branches).
  const fullBfs = bfsDistances(grid, cols, rows, entrance.col, entrance.row);
  const gems = [];

  // Early discoverable gem (3..8 steps from entrance inside R0)
  const earlyGemPool = r0Cells.filter(
    (c) => !occupied.has(c.idx) && c.dist >= 3 && c.dist <= 8
  );
  if (earlyGemPool.length > 0) {
    earlyGemPool.sort((a, b) => {
      const scoreA = (a.onMain ? 80 : 40) - Math.abs(a.dist - 5) * 10;
      const scoreB = (b.onMain ? 80 : 40) - Math.abs(b.dist - 5) * 10;
      return scoreB - scoreA;
    });
    const firstGem = earlyGemPool[0];
    gems.push({
      id: 1,
      col: firstGem.col,
      row: firstGem.row,
      idx: firstGem.idx,
      collected: false,
    });
    occupied.add(firstGem.idx);
  }

  const allGemCandidates = [];
  for (let idx = 0; idx < grid.length; idx += 1) {
    if (grid[idx] !== TILE.FLOOR || occupied.has(idx)) continue;
    const d = fullBfs.dist[idx];
    if (d <= 2) continue;
    const col = idx % cols;
    const row = (idx - col) / cols;
    const degree = countOpenNeighbors(grid, cols, rows, col, row);
    allGemCandidates.push({
      col,
      row,
      idx,
      dist: d,
      isDeadEnd: degree === 1,
      onMain: mainPathSet.has(idx),
    });
  }

  const shuffledGems = rng.shuffle(allGemCandidates).sort((a, b) => {
    const scoreA = (a.isDeadEnd ? 200 : 0) + (!a.onMain ? 80 : 0);
    const scoreB = (b.isDeadEnd ? 200 : 0) + (!b.onMain ? 80 : 0);
    return scoreB - scoreA;
  });

  for (const cand of shuffledGems) {
    if (gems.length >= cfg.gemCount) break;
    if (occupied.has(cand.idx)) continue;
    let tooClose = false;
    for (const g of gems) {
      if (Math.abs(g.col - cand.col) + Math.abs(g.row - cand.row) <= 2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    gems.push({
      id: gems.length + 1,
      col: cand.col,
      row: cand.row,
      idx: cand.idx,
      collected: false,
    });
    occupied.add(cand.idx);
  }

  // Top up gems if strict spacing skipped too many on small grids.
  for (const cand of shuffledGems) {
    if (gems.length >= cfg.gemCount) break;
    if (occupied.has(cand.idx)) continue;
    gems.push({
      id: gems.length + 1,
      col: cand.col,
      row: cand.row,
      idx: cand.idx,
      collected: false,
    });
    occupied.add(cand.idx);
  }

  // Step 7: Place floor traps primarily on wrong turns / side branches off the critical route.
  const criticalSet = new Set(mainPathSet);
  for (const k of keys) {
    const keyPath = reconstructPath(cols, r0Bfs.parent, entranceIdx, k.idx);
    if (keyPath) {
      for (const step of keyPath) criticalSet.add(step.idx);
    }
  }

  const trapCandidates = [];
  for (let idx = 0; idx < grid.length; idx += 1) {
    if (grid[idx] !== TILE.FLOOR || occupied.has(idx)) continue;
    const d = fullBfs.dist[idx];
    if (d <= 2) continue;
    const col = idx % cols;
    const row = (idx - col) / cols;
    const onCritical = criticalSet.has(idx);
    trapCandidates.push({ col, row, idx, dist: d, onCritical });
  }

  const shuffledTraps = rng.shuffle(trapCandidates).sort((a, b) => {
    if (a.onCritical !== b.onCritical) return a.onCritical ? 1 : -1;
    return 0;
  });

  const traps = [];
  for (const cand of shuffledTraps) {
    if (traps.length >= cfg.trapCount) break;
    if (occupied.has(cand.idx)) continue;
    let tooClose = false;
    for (const t of traps) {
      if (Math.abs(t.col - cand.col) + Math.abs(t.row - cand.row) <= 2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    traps.push({
      id: traps.length + 1,
      col: cand.col,
      row: cand.row,
      idx: cand.idx,
      triggered: false,
    });
    occupied.add(cand.idx);
  }

  return {
    cfg,
    cols,
    rows,
    grid,
    entrance,
    exit,
    doors,
    keys,
    gems,
    traps,
    optimalSteps: Math.max(1, fullBfs.dist[exitIdx]),
  };
}

export function createWorld({
  baseSeed,
  level = 1,
  screen = 'title',
  bestTimes = null,
} = {}) {
  const normalizedBase = normalizeSeed(baseSeed);
  const levelSeed = deriveLevelSeed(normalizedBase, level);
  const rng = createRng(levelSeed);
  const layout = generateMazeLayout(level, rng);

  const visited = new Uint8Array(layout.cols * layout.rows);
  visited[cellIndex(layout.cols, layout.entrance.col, layout.entrance.row)] = 1;

  const world = {
    baseSeed: normalizedBase,
    levelSeed,
    level,
    screen, // 'title' | 'play' | 'paused' | 'complete'
    cols: layout.cols,
    rows: layout.rows,
    grid: layout.grid,
    entrance: layout.entrance,
    exit: layout.exit,
    doors: layout.doors,
    keys: layout.keys,
    gems: layout.gems,
    traps: layout.traps,
    optimalSteps: layout.optimalSteps,
    visited,

    player: {
      col: layout.entrance.col,
      row: layout.entrance.row,
      fromCol: layout.entrance.col,
      fromRow: layout.entrance.row,
      moveT: 1,
      moving: false,
      facingX: 1,
      facingY: 0,
      bumpX: 0,
      bumpY: 0,
      bumpT: 0,
      keys: 0,
      pathQueue: [],
    },

    elapsed: 0,
    moves: 0,
    gemsCollected: 0,
    gemsTotal: layout.gems.length,
    trapsHit: 0,

    animTime: 0,
    trapFlash: 0,
    timePenaltyFlash: 0,

    particles: [],
    toasts: [],

    bestTimes: bestTimes || loadBestTimes(),
    isNewBest: false,
    rating: null,

    hoverTile: null,

    camera: {
      x: 0,
      y: 0,
      initialized: false,
    },
  };

  snapCameraToPlayer(world);
  return world;
}

export function getPlayerVisualPos(world) {
  const p = world.player;
  const rawT = p.moving ? Math.min(1, Math.max(0, p.moveT)) : 1;
  // Smooth ease-out curve for crisp, tactile cell-to-cell motion
  const eased = 1 - (1 - rawT) * (1 - rawT);

  let col = p.fromCol + (p.col - p.fromCol) * eased;
  let row = p.fromRow + (p.row - p.fromRow) * eased;

  if (p.bumpT > 0) {
    const phase = Math.sin((p.bumpT / BUMP_DURATION) * Math.PI);
    col += p.bumpX * phase * 0.22;
    row += p.bumpY * phase * 0.22;
  }

  return { col, row };
}

export function getViewportBounds() {
  return {
    x: 0,
    y: HUD_HEIGHT,
    width: LOGICAL_WIDTH,
    height: LOGICAL_HEIGHT - HUD_HEIGHT,
  };
}

export function computeTargetCamera(world) {
  const view = getViewportBounds();
  const mazeW = world.cols * TILE_SIZE;
  const mazeH = world.rows * TILE_SIZE;
  const vis = getPlayerVisualPos(world);
  const px = (vis.col + 0.5) * TILE_SIZE;
  const py = (vis.row + 0.5) * TILE_SIZE;

  const pad = 28;
  let camX;
  if (mazeW + pad * 2 <= view.width) {
    camX = -(view.width - mazeW) / 2;
  } else {
    const minX = -pad;
    const maxX = mazeW - view.width + pad;
    camX = Math.max(minX, Math.min(maxX, px - view.width / 2));
  }

  let camY;
  if (mazeH + pad * 2 <= view.height) {
    camY = -(view.height - mazeH) / 2;
  } else {
    const minY = -pad;
    const maxY = mazeH - view.height + pad;
    camY = Math.max(minY, Math.min(maxY, py - view.height / 2));
  }

  return { x: camX, y: camY };
}

export function snapCameraToPlayer(world) {
  const target = computeTargetCamera(world);
  world.camera.x = target.x;
  world.camera.y = target.y;
  world.camera.initialized = true;
}

export function getDoorAt(world, col, row) {
  for (const d of world.doors) {
    if (d.col === col && d.row === row) return d;
  }
  return null;
}

export function getGemAt(world, col, row) {
  for (const g of world.gems) {
    if (!g.collected && g.col === col && g.row === row) return g;
  }
  return null;
}

export function getKeyAt(world, col, row) {
  for (const k of world.keys) {
    if (!k.collected && k.col === col && k.row === row) return k;
  }
  return null;
}

export function getTrapAt(world, col, row) {
  for (const t of world.traps) {
    if (t.col === col && t.row === row) return t;
  }
  return null;
}

export function isCellPassable(world, col, row, { allowLockedDoors = false } = {}) {
  if (col < 0 || row < 0 || col >= world.cols || row >= world.rows) return false;
  if (world.grid[cellIndex(world.cols, col, row)] !== TILE.FLOOR) return false;
  const door = getDoorAt(world, col, row);
  if (door && !door.unlocked && !allowLockedDoors) return false;
  return true;
}

export function isTileVisibleForClick(world, col, row) {
  if (col < 0 || row < 0 || col >= world.cols || row >= world.rows) return false;
  if (world.grid[cellIndex(world.cols, col, row)] !== TILE.FLOOR) return false;
  const vis = getPlayerVisualPos(world);
  const dx = col - vis.col;
  const dy = row - vis.row;
  return Math.hypot(dx, dy) <= CLICK_VISIBLE_RADIUS_TILES;
}

export function findShortestPath(
  world,
  startCol,
  startRow,
  targetCol,
  targetRow,
  { allowLockedDoors = false, avoidArmedTraps = false } = {}
) {
  if (startCol === targetCol && startRow === targetRow) return [];
  const { cols, rows } = world;
  if (targetCol < 0 || targetRow < 0 || targetCol >= cols || targetRow >= rows) return null;

  const size = cols * rows;
  const startIdx = cellIndex(cols, startCol, startRow);
  const targetIdx = cellIndex(cols, targetCol, targetRow);

  const visited = new Uint8Array(size);
  const parent = new Int32Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;

  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  while (head < tail) {
    const cur = queue[head++];
    if (cur === targetIdx) break;
    const cc = cur % cols;
    const cr = (cur - cc) / cols;

    for (let i = 0; i < 4; i += 1) {
      const nc = cc + CARDINALS[i].dx;
      const nr = cr + CARDINALS[i].dy;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const nIdx = cellIndex(cols, nc, nr);
      if (visited[nIdx]) continue;
      if (world.grid[nIdx] !== TILE.FLOOR) continue;

      const door = getDoorAt(world, nc, nr);
      if (door && !door.unlocked && !allowLockedDoors && nIdx !== targetIdx) {
        continue;
      }
      if (door && !door.unlocked && !allowLockedDoors && nIdx === targetIdx) {
        continue;
      }

      if (avoidArmedTraps && nIdx !== targetIdx) {
        const trap = getTrapAt(world, nc, nr);
        if (trap && !trap.triggered) continue;
      }

      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!visited[targetIdx]) return null;

  const steps = [];
  let cur = targetIdx;
  while (cur !== startIdx) {
    const col = cur % cols;
    const row = (cur - col) / cols;
    steps.push({ col, row });
    cur = parent[cur];
  }
  steps.reverse();
  return steps;
}

export function requestPathToTile(world, targetCol, targetRow) {
  if (world.screen !== 'play') return false;
  if (!isTileVisibleForClick(world, targetCol, targetRow)) return false;

  const p = world.player;
  const startCol = p.col;
  const startRow = p.row;
  if (startCol === targetCol && startRow === targetRow) return false;

  const targetDoor = getDoorAt(world, targetCol, targetRow);
  const canStepLockedTarget = Boolean(targetDoor && !targetDoor.unlocked);

  // First try strictly open path
  let path = findShortestPath(world, startCol, startRow, targetCol, targetRow, {
    allowLockedDoors: false,
  });

  // If clicking directly on a visible locked door, walk right up to it (unlocking if holding a key, or bumping if not)
  if (!path && canStepLockedTarget) {
    // Find shortest open path to any open neighbor adjacent to the locked door, then append the door tile
    let bestApproach = null;
    for (let i = 0; i < 4; i += 1) {
      const ac = targetCol + CARDINALS[i].dx;
      const ar = targetRow + CARDINALS[i].dy;
      if (!isCellPassable(world, ac, ar, { allowLockedDoors: false })) continue;
      const approach = findShortestPath(world, startCol, startRow, ac, ar, {
        allowLockedDoors: false,
      });
      if (approach && (!bestApproach || approach.length < bestApproach.length)) {
        bestApproach = approach;
      }
    }
    if (bestApproach) {
      path = [...bestApproach, { col: targetCol, row: targetRow }];
    }
  }

  if (!path || path.length === 0) return false;
  p.pathQueue = path;
  return true;
}

function spawnParticles(world, col, row, color, count, speed = 75) {
  const cx = (col + 0.5) * TILE_SIZE;
  const cy = (row + 0.5) * TILE_SIZE;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + ((world.animTime * 17 + i * 2.3) % 0.6);
    const mag = speed * (0.45 + ((i * 37) % 10) / 16);
    world.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag,
      life: 0.48 + ((i * 19) % 10) * 0.03,
      maxLife: 0.78,
      radius: 2 + (i % 3),
      color,
    });
  }
}

function addToast(world, col, row, text, color) {
  world.toasts.push({
    x: (col + 0.5) * TILE_SIZE,
    y: (row + 0.25) * TILE_SIZE,
    text,
    color,
    life: 1.05,
    maxLife: 1.05,
  });
}

export function computeRating(world) {
  const gemRatio = world.gemsTotal > 0 ? world.gemsCollected / world.gemsTotal : 1;
  const parTime = world.optimalSteps * 0.36 + 5.0;

  let stars = 1;
  if (gemRatio >= 0.8 && world.elapsed <= parTime * 1.45 && world.trapsHit === 0) {
    stars = 3;
  } else if (gemRatio >= 0.45 && world.elapsed <= parTime * 2.1 && world.trapsHit <= 1) {
    stars = 2;
  } else if (world.elapsed <= parTime * 1.25 && world.trapsHit === 0) {
    stars = 2;
  }

  const titles = {
    3: { grade: 'S', label: 'Radiant Guide' },
    2: { grade: 'A', label: 'Swift Explorer' },
    1: { grade: 'B', label: 'Lantern Bearer' },
  };

  return {
    stars,
    grade: titles[stars].grade,
    label: titles[stars].label,
    parTime,
  };
}

export function tryStepDirection(world, dx, dy, eventsOut = null) {
  if (world.screen !== 'play') return false;
  const p = world.player;
  if (p.moving) return false;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return false;

  p.facingX = dx;
  p.facingY = dy;

  const nc = p.col + dx;
  const nr = p.row + dy;
  if (nc < 0 || nr < 0 || nc >= world.cols || nr >= world.rows) return false;
  if (world.grid[cellIndex(world.cols, nc, nr)] !== TILE.FLOOR) return false;

  const door = getDoorAt(world, nc, nr);
  if (door && !door.unlocked) {
    if (p.keys > 0) {
      p.keys -= 1;
      door.unlocked = true;
      spawnParticles(world, nc, nr, PALETTE.keyGold, 14, 95);
      addToast(world, nc, nr, 'UNLOCKED!', PALETTE.keyBright);
      if (eventsOut) eventsOut.push('unlock');
    } else {
      p.bumpX = dx;
      p.bumpY = dy;
      p.bumpT = BUMP_DURATION;
      p.pathQueue = [];
      addToast(world, nc, nr, 'LOCKED — NEED KEY', PALETTE.textAccent);
      if (eventsOut) eventsOut.push('locked');
      return false;
    }
  }

  p.fromCol = p.col;
  p.fromRow = p.row;
  p.col = nc;
  p.row = nr;
  p.moveT = 0;
  p.moving = true;
  world.moves += 1;

  if (eventsOut) eventsOut.push('step');
  return true;
}

function handleTileArrival(world, col, row, eventsOut) {
  world.visited[cellIndex(world.cols, col, row)] = 1;

  const gem = getGemAt(world, col, row);
  if (gem) {
    gem.collected = true;
    world.gemsCollected += 1;
    spawnParticles(world, col, row, PALETTE.gemBright, 12, 85);
    addToast(world, col, row, '+1 GEM', PALETTE.gemBright);
    if (eventsOut) eventsOut.push('gem');
  }

  const key = getKeyAt(world, col, row);
  if (key) {
    key.collected = true;
    world.player.keys += 1;
    spawnParticles(world, col, row, PALETTE.keyGold, 14, 90);
    addToast(world, col, row, 'KEY FOUND!', PALETTE.keyBright);
    if (eventsOut) eventsOut.push('key');
  }

  const trap = getTrapAt(world, col, row);
  if (trap && !trap.triggered) {
    trap.triggered = true;
    world.trapsHit += 1;
    world.elapsed += TRAP_PENALTY_SECONDS;
    world.trapFlash = TRAP_FLASH_DURATION;
    world.timePenaltyFlash = 1.0;
    spawnParticles(world, col, row, PALETTE.trapCore, 16, 110);
    addToast(world, col, row, `+${TRAP_PENALTY_SECONDS.toFixed(0)}s TRAP!`, PALETTE.textDanger);
    if (eventsOut) eventsOut.push('trap');
  }

  if (col === world.exit.col && row === world.exit.row) {
    world.player.pathQueue = [];
    world.screen = 'complete';
    world.rating = computeRating(world);
    const saved = saveBestTime(world.level, world.elapsed);
    world.bestTimes = saved.bestTimes;
    world.isNewBest = saved.isNewBest;
    spawnParticles(world, col, row, PALETTE.exitBright, 26, 130);
    spawnParticles(world, col, row, PALETTE.lanternAmber, 14, 80);
    if (eventsOut) eventsOut.push('exit');
  }
}

export function updateWorld(world, dt, heldDir = null, eventsOut = null) {
  world.animTime += dt;

  // Update visual particles even on title/complete overlays
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const pt = world.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.92;
    pt.vy *= 0.92;
  }

  for (let i = world.toasts.length - 1; i >= 0; i -= 1) {
    const toast = world.toasts[i];
    toast.life -= dt;
    toast.y -= 24 * dt;
    if (toast.life <= 0) {
      world.toasts.splice(i, 1);
    }
  }

  if (world.trapFlash > 0) {
    world.trapFlash = Math.max(0, world.trapFlash - dt);
  }
  if (world.timePenaltyFlash > 0) {
    world.timePenaltyFlash = Math.max(0, world.timePenaltyFlash - dt);
  }

  if (world.screen === 'play') {
    world.elapsed += dt;

    const p = world.player;
    if (p.bumpT > 0) {
      p.bumpT = Math.max(0, p.bumpT - dt);
    }

    if (p.moving) {
      p.moveT += dt / STEP_DURATION;
      if (p.moveT >= 1) {
        p.moveT = 1;
        p.moving = false;
        p.fromCol = p.col;
        p.fromRow = p.row;
        handleTileArrival(world, p.col, p.row, eventsOut);
      }
    }

    if (!p.moving && world.screen === 'play') {
      if (heldDir && (heldDir.dx !== 0 || heldDir.dy !== 0)) {
        p.pathQueue = [];
        tryStepDirection(world, heldDir.dx, heldDir.dy, eventsOut);
      } else if (p.pathQueue.length > 0) {
        const next = p.pathQueue.shift();
        const dx = next.col - p.col;
        const dy = next.row - p.row;
        if (Math.abs(dx) + Math.abs(dy) === 1) {
          const moved = tryStepDirection(world, dx, dy, eventsOut);
          if (!moved) {
            p.pathQueue = [];
          }
        } else {
          p.pathQueue = [];
        }
      }
    }
  }

  // Smooth camera tracking
  const targetCam = computeTargetCamera(world);
  if (!world.camera.initialized) {
    world.camera.x = targetCam.x;
    world.camera.y = targetCam.y;
    world.camera.initialized = true;
  } else {
    const lerp = Math.min(1, dt * 10);
    world.camera.x += (targetCam.x - world.camera.x) * lerp;
    world.camera.y += (targetCam.y - world.camera.y) * lerp;
  }
}

export function formatTime(seconds) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}
