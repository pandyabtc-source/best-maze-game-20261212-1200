// Deterministic screenshot staging for Lantern Maze (?shot=start|play|end&seed=N).
// Uses the game's real movement rules and BFS pathfinding — never teleports through walls.

import { FIXED_DT } from './config.js';
import {
  createWorld,
  findShortestPath,
  snapCameraToPlayer,
  tryStepDirection,
  updateWorld,
} from './world.js';

function walkPathWithRealMovement(world, path, shouldStop = null) {
  if (!path || path.length === 0) return;

  for (const step of path) {
    if (world.screen !== 'play') return;
    const dx = step.col - world.player.col;
    const dy = step.row - world.player.row;
    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      return;
    }

    const started = tryStepDirection(world, dx, dy);
    if (!started) {
      return;
    }

    let safety = 0;
    while (world.player.moving && world.screen === 'play' && safety < 120) {
      updateWorld(world, FIXED_DT);
      safety += 1;
    }

    if (shouldStop && shouldStop(world)) {
      return;
    }
  }
}

function findNearestTargetPath(world, targets, { allowLockedDoors = false } = {}) {
  const p = world.player;
  let best = null;

  for (const target of targets) {
    let path = findShortestPath(world, p.col, p.row, target.col, target.row, {
      allowLockedDoors,
      avoidArmedTraps: true,
    });
    if (!path) {
      path = findShortestPath(world, p.col, p.row, target.col, target.row, {
        allowLockedDoors,
        avoidArmedTraps: false,
      });
    }
    if (path && (!best || path.length < best.length)) {
      best = path;
    }
  }

  return best;
}

function findExitPath(world, { allowLockedDoors = false } = {}) {
  const p = world.player;
  let path = findShortestPath(world, p.col, p.row, world.exit.col, world.exit.row, {
    allowLockedDoors,
    avoidArmedTraps: true,
  });
  if (!path) {
    path = findShortestPath(world, p.col, p.row, world.exit.col, world.exit.row, {
      allowLockedDoors,
      avoidArmedTraps: false,
    });
  }
  return path;
}

function advanceAutopilot(world, mode) {
  world.screen = 'play';

  // Phase 1: Always collect at least one reachable gem first.
  const openGems = world.gems.filter((g) => !g.collected);
  const firstGemPath = findNearestTargetPath(world, openGems, { allowLockedDoors: false });
  if (firstGemPath && firstGemPath.length > 0) {
    walkPathWithRealMovement(world, firstGemPath);
  }

  if (mode === 'play') {
    const targetMoves = Math.max(20, Math.floor(world.optimalSteps * 0.72));
    let guard = 0;

    while (world.screen === 'play' && world.moves < targetMoves && guard < 16) {
      guard += 1;

      // Prefer heading toward the exit if currently open, stopping well before entering it.
      const exitPath = findExitPath(world, { allowLockedDoors: false });
      if (exitPath && exitPath.length > 2) {
        const safeSlice = exitPath.slice(0, exitPath.length - 2);
        walkPathWithRealMovement(
          world,
          safeSlice,
          (w) => w.moves >= targetMoves && w.gemsCollected >= 1
        );
        break;
      }

      // Otherwise grab a reachable key or walk partway toward a locked door if holding a key.
      if (world.player.keys > 0) {
        const lockedExitPath = findExitPath(world, { allowLockedDoors: true });
        if (lockedExitPath && lockedExitPath.length > 2) {
          const safeSlice = lockedExitPath.slice(0, lockedExitPath.length - 2);
          walkPathWithRealMovement(
            world,
            safeSlice,
            (w) => w.moves >= targetMoves && w.gemsCollected >= 1
          );
          continue;
        }
      }

      const remainingKeys = world.keys.filter((k) => !k.collected);
      const keyPath = findNearestTargetPath(world, remainingKeys, { allowLockedDoors: false });
      if (keyPath && keyPath.length > 0) {
        walkPathWithRealMovement(
          world,
          keyPath,
          (w) => w.moves >= targetMoves && w.gemsCollected >= 1
        );
        continue;
      }

      // Fallback: collect another reachable gem so the mid-game shot is lively.
      const moreGems = world.gems.filter((g) => !g.collected);
      const gemPath = findNearestTargetPath(world, moreGems, { allowLockedDoors: false });
      if (gemPath && gemPath.length > 0) {
        walkPathWithRealMovement(world, gemPath, (w) => w.moves >= targetMoves);
      } else {
        break;
      }
    }

    // Tick a couple of frames so particles/camera feel natural.
    for (let i = 0; i < 6; i += 1) {
      updateWorld(world, FIXED_DT);
    }
    snapCameraToPlayer(world);
    return;
  }

  // Mode 'end': navigate all the way to the exit gate using real rules & pathfinding.
  let guard = 0;
  while (world.screen === 'play' && guard < 40) {
    guard += 1;

    // 1. Direct open path to exit?
    const openExit = findExitPath(world, { allowLockedDoors: false });
    if (openExit && openExit.length > 0) {
      walkPathWithRealMovement(world, openExit);
      continue;
    }

    // 2. Have a key and a locked door lies on the route to exit?
    if (world.player.keys > 0) {
      const pathThroughDoor = findExitPath(world, { allowLockedDoors: true });
      if (pathThroughDoor && pathThroughDoor.length > 0) {
        // Walk until we unlock a door or finish the path.
        const prevKeys = world.player.keys;
        walkPathWithRealMovement(world, pathThroughDoor, (w) => w.player.keys < prevKeys);
        continue;
      }
    }

    // 3. Need a key: walk to nearest reachable uncollected key.
    const remainingKeys = world.keys.filter((k) => !k.collected);
    const keyPath = findNearestTargetPath(world, remainingKeys, { allowLockedDoors: false });
    if (keyPath && keyPath.length > 0) {
      walkPathWithRealMovement(world, keyPath);
      continue;
    }

    break;
  }

  // Let celebratory exit particles expand briefly.
  for (let i = 0; i < 14; i += 1) {
    updateWorld(world, FIXED_DT);
  }
  snapCameraToPlayer(world);
}

export function stageShotWorld(shotName, seedValue) {
  const mode = String(shotName || 'start').toLowerCase();
  const world = createWorld({
    baseSeed: seedValue ?? 7,
    level: 1,
    screen: 'title',
    bestTimes: {},
  });

  if (mode === 'start') {
    for (let i = 0; i < 18; i += 1) {
      updateWorld(world, FIXED_DT);
    }
    snapCameraToPlayer(world);
    return world;
  }

  if (mode === 'play') {
    advanceAutopilot(world, 'play');
    return world;
  }

  if (mode === 'end') {
    advanceAutopilot(world, 'end');
    return world;
  }

  return world;
}

export function runShotMode({ shot, seed, renderer, announce }) {
  const world = stageShotWorld(shot, seed);
  if (announce) {
    announce(`Lantern Maze screenshot staged: ${shot}`);
  }

  // Paint twice across resize/frame settlement, then signal readiness.
  renderer.resize();
  renderer.render(world, { isMuted: false });

  window.requestAnimationFrame(() => {
    renderer.resize();
    renderer.render(world, { isMuted: false });
    window.__shotReady = true;
  });

  return world;
}
