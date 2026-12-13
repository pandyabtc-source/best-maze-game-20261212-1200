// Main entry point for Lantern Maze: fixed 60 Hz timestep loop and shot staging switch.

import { createAudio } from './audio.js';
import { FIXED_DT } from './config.js';
import { attachInput } from './input.js';
import { generateRandomSeed, normalizeSeed } from './random.js';
import { createRenderer } from './render.js';
import { runShotMode } from './shots.js';
import {
  createWorld,
  formatTime,
  requestPathToTile,
  updateWorld,
} from './world.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

function announce(message) {
  if (statusEl) {
    statusEl.textContent = message;
  }
}

function handleWorldEvents(events, world, audio) {
  for (const evt of events) {
    switch (evt) {
      case 'step':
        audio.playStep();
        break;
      case 'gem':
        audio.playGem();
        announce(`Gem collected (${world.gemsCollected} of ${world.gemsTotal}).`);
        break;
      case 'key':
        audio.playKey();
        announce(`Key found! Keys held: ${world.player.keys}.`);
        break;
      case 'unlock':
        audio.playUnlock();
        announce('Locked door unlocked.');
        break;
      case 'locked':
        audio.playLockedClunk();
        announce('Door is locked. Find a key first.');
        break;
      case 'trap':
        audio.playTrap();
        announce(`Trap triggered! Plus 4 seconds penalty.`);
        break;
      case 'exit':
        audio.playExitFanfare();
        announce(
          `Level ${world.level} complete in ${formatTime(world.elapsed)} with ${world.gemsCollected} of ${world.gemsTotal} gems.`
        );
        break;
      default:
        break;
    }
  }
}

function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  const shotParam = params.get('shot');
  const seedParam = params.get('seed');

  const renderer = createRenderer(canvas);
  window.addEventListener('resize', () => renderer.resize());

  // Screenshot staging mode: no interactive loop, paint twice, set window.__shotReady = true.
  if (shotParam) {
    runShotMode({
      shot: shotParam,
      seed: seedParam !== null ? normalizeSeed(seedParam) : 7,
      renderer,
      announce,
    });
    return;
  }

  const audio = createAudio();
  const hasExplicitSeed = seedParam !== null && seedParam.trim() !== '';
  let runBaseSeed = hasExplicitSeed ? normalizeSeed(seedParam) : generateRandomSeed();

  let world = createWorld({
    baseSeed: runBaseSeed,
    level: 1,
    screen: 'title',
  });

  announce('Lantern Maze ready. Press Space or click to play.');

  function startLevel(levelNumber, { freshSeed = false } = {}) {
    if (freshSeed && !hasExplicitSeed) {
      runBaseSeed = generateRandomSeed();
    }
    world = createWorld({
      baseSeed: runBaseSeed,
      level: levelNumber,
      screen: 'play',
    });
    announce(`Level ${world.level} started.`);
  }

  const input = attachInput(canvas, renderer, {
    onUserGesture() {
      audio.unlock();
    },

    onPrimaryAction() {
      if (world.screen === 'title') {
        audio.playUiTick();
        world.screen = 'play';
        announce(`Level ${world.level} started.`);
      } else if (world.screen === 'complete') {
        audio.playUiTick();
        startLevel(world.level + 1);
      } else if (world.screen === 'paused') {
        audio.playUiTick();
        world.screen = 'play';
        announce('Game resumed.');
      }
    },

    onTogglePause() {
      if (world.screen === 'play') {
        audio.playUiTick();
        world.screen = 'paused';
        announce('Game paused.');
      } else if (world.screen === 'paused') {
        audio.playUiTick();
        world.screen = 'play';
        announce('Game resumed.');
      }
    },

    onRestart() {
      if (world.screen === 'title') return;
      audio.playUiTick();
      startLevel(world.level, { freshSeed: false });
      announce(`Level ${world.level} restarted.`);
    },

    onToggleMute() {
      const muted = audio.toggleMute();
      announce(muted ? 'Audio muted.' : 'Audio enabled.');
    },

    onHoverLogical(lx, ly) {
      if (world.screen !== 'play' || lx < 0 || ly < 0) {
        world.hoverTile = null;
        return;
      }
      world.hoverTile = renderer.logicalToTile(world, lx, ly);
    },

    onClickLogical(lx, ly) {
      if (world.screen === 'title') {
        audio.playUiTick();
        world.screen = 'play';
        announce(`Level ${world.level} started.`);
        return;
      }
      if (world.screen === 'paused') {
        audio.playUiTick();
        world.screen = 'play';
        announce('Game resumed.');
        return;
      }
      if (world.screen === 'complete') {
        audio.playUiTick();
        startLevel(world.level + 1);
        return;
      }
      if (world.screen === 'play') {
        const tile = renderer.logicalToTile(world, lx, ly);
        if (tile) {
          requestPathToTile(world, tile.col, tile.row);
        }
      }
    },
  });

  let lastTimestamp = performance.now();
  let accumulator = 0;

  function frame(now) {
    const rawDt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    const clampedDt = Math.min(0.1, Math.max(0, rawDt));
    accumulator += clampedDt;

    const events = [];
    while (accumulator >= FIXED_DT) {
      const dir = world.screen === 'play' ? input.getActiveDirection() : null;
      updateWorld(world, FIXED_DT, dir, events);
      accumulator -= FIXED_DT;
    }

    if (events.length > 0) {
      handleWorldEvents(events, world, audio);
    }

    renderer.render(world, { isMuted: audio.isMuted() });
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
}

bootstrap();
