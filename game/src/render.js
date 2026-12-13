// Canvas 2D renderer for Lantern Maze: fixed 960x600 playfield scaled cleanly to window.

import {
  HUD_HEIGHT,
  LANTERN_RADIUS_TILES,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  TILE,
  TILE_SIZE,
  TRAP_FLASH_DURATION,
} from './config.js';
import {
  cellIndex,
  formatTime,
  getPlayerVisualPos,
  getViewportBounds,
  isTileVisibleForClick,
} from './world.js';

export const MUTE_BUTTON_RECT = Object.freeze({
  x: LOGICAL_WIDTH - 106,
  y: 11,
  w: 92,
  h: 32,
});

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawStar(ctx, cx, cy, outerR, innerR, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = PALETTE.lanternAmber;
    ctx.fill();
    ctx.strokeStyle = PALETTE.lanternCore;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 194, 92, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawMiniGemIcon(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.78, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.78, cy);
  ctx.closePath();
  ctx.fillStyle = PALETTE.gemMid;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.72);
  ctx.lineTo(cx + r * 0.36, cy - r * 0.08);
  ctx.lineTo(cx, cy + r * 0.25);
  ctx.lineTo(cx - r * 0.36, cy - r * 0.08);
  ctx.closePath();
  ctx.fillStyle = PALETTE.gemBright;
  ctx.fill();
  ctx.restore();
}

function drawMiniKeyIcon(ctx, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = PALETTE.keyGold;
  ctx.fillStyle = PALETTE.keyGold;
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(-4.5, 0, 3.6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(8, 0);
  ctx.moveTo(4.5, 0);
  ctx.lineTo(4.5, 3.5);
  ctx.moveTo(7.2, 0);
  ctx.lineTo(7.2, 2.8);
  ctx.stroke();
  ctx.restore();
}

function drawLanternEmblem(ctx, cx, cy, scale, animTime) {
  const flicker = 1 + Math.sin(animTime * 7.2) * 0.07 + Math.sin(animTime * 13.5) * 0.04;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Outer warm glow
  const glow = ctx.createRadialGradient(0, 2, 2, 0, 2, 34 * flicker);
  glow.addColorStop(0, 'rgba(255, 224, 138, 0.55)');
  glow.addColorStop(0.5, 'rgba(255, 166, 52, 0.18)');
  glow.addColorStop(1, 'rgba(255, 130, 30, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 2, 34 * flicker, 0, Math.PI * 2);
  ctx.fill();

  // Top handle ring
  ctx.strokeStyle = PALETTE.keyGold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -16, 4.5, Math.PI, 0);
  ctx.stroke();

  // Cap & base
  ctx.fillStyle = '#5f4627';
  ctx.strokeStyle = PALETTE.keyGold;
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, -10, -12, 20, 4.5, 2);
  ctx.fill();
  ctx.stroke();

  drawRoundedRect(ctx, -11, 12, 22, 4.5, 2);
  ctx.fill();
  ctx.stroke();

  // Glass chamber
  ctx.fillStyle = 'rgba(255, 198, 92, 0.28)';
  ctx.fillRect(-8, -7.5, 16, 19.5);

  // Flame
  ctx.beginPath();
  ctx.moveTo(0, -5.5 * flicker);
  ctx.quadraticCurveTo(5.5, 2, 0, 9.5);
  ctx.quadraticCurveTo(-5.5, 2, 0, -5.5 * flicker);
  ctx.fillStyle = PALETTE.lanternAmber;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -2 * flicker);
  ctx.quadraticCurveTo(2.6, 2.5, 0, 7.5);
  ctx.quadraticCurveTo(-2.6, 2.5, 0, -2 * flicker);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.fill();

  // Lantern bars
  ctx.strokeStyle = PALETTE.keyGold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -7.5);
  ctx.lineTo(-8, 12);
  ctx.moveTo(8, -7.5);
  ctx.lineTo(8, 12);
  ctx.stroke();

  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const fogCanvas = document.createElement('canvas');
  fogCanvas.width = LOGICAL_WIDTH;
  fogCanvas.height = LOGICAL_HEIGHT - HUD_HEIGHT;
  const fogCtx = fogCanvas.getContext('2d');

  const layout = {
    cssWidth: LOGICAL_WIDTH,
    cssHeight: LOGICAL_HEIGHT,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(320, Math.round(rect.width || window.innerWidth || LOGICAL_WIDTH));
    const cssHeight = Math.max(240, Math.round(rect.height || window.innerHeight || LOGICAL_HEIGHT));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const targetW = Math.round(cssWidth * dpr);
    const targetH = Math.round(cssHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const scale = Math.min(cssWidth / LOGICAL_WIDTH, cssHeight / LOGICAL_HEIGHT);
    layout.cssWidth = cssWidth;
    layout.cssHeight = cssHeight;
    layout.dpr = dpr;
    layout.scale = scale;
    layout.offsetX = (cssWidth - LOGICAL_WIDTH * scale) / 2;
    layout.offsetY = (cssHeight - LOGICAL_HEIGHT * scale) / 2;
  }

  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return {
      x: (cx - layout.offsetX) / layout.scale,
      y: (cy - layout.offsetY) / layout.scale,
    };
  }

  function logicalToTile(world, lx, ly) {
    const view = getViewportBounds();
    if (lx < view.x || lx > view.x + view.width || ly < view.y || ly > view.y + view.height) {
      return null;
    }
    const worldX = lx - view.x + world.camera.x;
    const worldY = ly - view.y + world.camera.y;
    const col = Math.floor(worldX / TILE_SIZE);
    const row = Math.floor(worldY / TILE_SIZE);
    if (col < 0 || row < 0 || col >= world.cols || row >= world.rows) return null;
    return { col, row };
  }

  function drawMazeFloorsAndWalls(world, view) {
    const startCol = Math.max(0, Math.floor(world.camera.x / TILE_SIZE) - 1);
    const endCol = Math.min(world.cols - 1, Math.ceil((world.camera.x + view.width) / TILE_SIZE) + 1);
    const startRow = Math.max(0, Math.floor(world.camera.y / TILE_SIZE) - 1);
    const endRow = Math.min(world.rows - 1, Math.ceil((world.camera.y + view.height) / TILE_SIZE) + 1);

    // Subtle stone perimeter backdrop under the maze
    ctx.fillStyle = PALETTE.bgVoid;
    ctx.fillRect(0, 0, world.cols * TILE_SIZE, world.rows * TILE_SIZE);

    // Pass 1: Floor tiles
    for (let row = startRow; row <= endRow; row += 1) {
      for (let col = startCol; col <= endCol; col += 1) {
        const idx = cellIndex(world.cols, col, row);
        if (world.grid[idx] !== TILE.FLOOR) continue;

        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        const checker = (col + row) % 2 === 0;
        ctx.fillStyle = checker ? PALETTE.floorBase : PALETTE.floorAlt;
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Subtle stone slab outline
        ctx.strokeStyle = PALETTE.floorGroove;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

        // Warm hint on visited corridor tiles
        if (world.visited[idx]) {
          ctx.fillStyle = PALETTE.floorVisitedTint;
          ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }

        // Entrance tile subtle floor sigil
        if (col === world.entrance.col && row === world.entrance.row) {
          ctx.strokeStyle = 'rgba(255, 194, 92, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x + TILE_SIZE / 2, y + TILE_SIZE / 2, TILE_SIZE * 0.3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Pass 2: Traps (on floor)
    for (const trap of world.traps) {
      if (trap.col < startCol || trap.col > endCol || trap.row < startRow || trap.row > endRow) {
        continue;
      }
      const cx = (trap.col + 0.5) * TILE_SIZE;
      const cy = (trap.row + 0.5) * TILE_SIZE;
      const pulse = 0.65 + 0.35 * Math.sin(world.animTime * 4.2 + trap.id * 1.3);

      if (!trap.triggered) {
        // Subtle crimson floor glow
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE_SIZE * 0.48);
        grad.addColorStop(0, `rgba(232, 72, 85, ${0.26 * pulse})`);
        grad.addColorStop(1, 'rgba(232, 72, 85, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, TILE_SIZE * 0.48, 0, Math.PI * 2);
        ctx.fill();

        // Recessed pressure plate ring & rune spikes
        ctx.strokeStyle = PALETTE.trapRing;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = PALETTE.trapCore;
        for (let i = 0; i < 4; i += 1) {
          const a = (i * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
          ctx.lineTo(cx + Math.cos(a + 0.25) * 5, cy + Math.sin(a + 0.25) * 5);
          ctx.lineTo(cx + Math.cos(a - 0.25) * 5, cy + Math.sin(a - 0.25) * 5);
          ctx.closePath();
          ctx.fill();
        }

        ctx.fillStyle = `rgba(255, 130, 140, ${0.6 + 0.4 * pulse})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Spent / sprung trap scorched floor mark
        ctx.strokeStyle = PALETTE.trapSpent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 6, cy - 6);
        ctx.lineTo(cx + 6, cy + 6);
        ctx.moveTo(cx + 6, cy - 6);
        ctx.lineTo(cx - 6, cy + 6);
        ctx.stroke();
      }
    }

    // Pass 3: Exit Gate (luminous green-gold portal)
    {
      const ex = world.exit.col * TILE_SIZE;
      const ey = world.exit.row * TILE_SIZE;
      const cx = ex + TILE_SIZE / 2;
      const cy = ey + TILE_SIZE / 2;
      const pulse = 0.85 + 0.15 * Math.sin(world.animTime * 3.4);

      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, TILE_SIZE * 0.95 * pulse);
      halo.addColorStop(0, 'rgba(232, 255, 156, 0.72)');
      halo.addColorStop(0.45, 'rgba(104, 235, 130, 0.34)');
      halo.addColorStop(1, 'rgba(31, 122, 76, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE_SIZE * 0.95 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Ornate arched gate frame
      ctx.strokeStyle = PALETTE.exitMid;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy - 1, 14, Math.PI, 0);
      ctx.lineTo(cx + 14, cy + 14);
      ctx.lineTo(cx - 14, cy + 14);
      ctx.closePath();
      ctx.fillStyle = 'rgba(26, 92, 62, 0.65)';
      ctx.fill();
      ctx.stroke();

      // Inner luminous portal shimmer
      ctx.beginPath();
      ctx.arc(cx, cy, 9 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.exitBright;
      ctx.fill();

      // Rotating arcane diamonds around gate
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(world.animTime * 1.1);
      ctx.strokeStyle = PALETTE.exitBright;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.restore();
    }

    // Pass 4: Doors (locked or unlocked)
    for (const door of world.doors) {
      if (door.col < startCol || door.col > endCol || door.row < startRow || door.row > endRow) {
        continue;
      }
      const x = door.col * TILE_SIZE;
      const y = door.row * TILE_SIZE;
      const cx = x + TILE_SIZE / 2;
      const cy = y + TILE_SIZE / 2;

      if (door.unlocked) {
        // Open stone-and-timber threshold posts
        ctx.fillStyle = PALETTE.doorOpenFrame;
        if (door.orientation === 'vertical') {
          ctx.fillRect(x + 15, y, 14, 6);
          ctx.fillRect(x + 15, y + TILE_SIZE - 6, 14, 6);
        } else {
          ctx.fillRect(x, y + 15, 6, 14);
          ctx.fillRect(x + TILE_SIZE - 6, y + 15, 6, 14);
        }
        continue;
      }

      // Locked heavy timber & iron barrier
      ctx.save();
      if (door.orientation === 'vertical') {
        ctx.fillStyle = PALETTE.doorWood;
        ctx.fillRect(x + 12, y + 2, 20, TILE_SIZE - 4);
        ctx.strokeStyle = PALETTE.doorFrame;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 12, y + 2, 20, TILE_SIZE - 4);

        // Iron crossbands
        ctx.fillStyle = PALETTE.doorIron;
        ctx.fillRect(x + 11, y + 8, 22, 4);
        ctx.fillRect(x + 11, y + TILE_SIZE - 12, 22, 4);
      } else {
        ctx.fillStyle = PALETTE.doorWood;
        ctx.fillRect(x + 2, y + 12, TILE_SIZE - 4, 20);
        ctx.strokeStyle = PALETTE.doorFrame;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 12, TILE_SIZE - 4, 20);

        ctx.fillStyle = PALETTE.doorIron;
        ctx.fillRect(x + 8, y + 11, 4, 22);
        ctx.fillRect(x + TILE_SIZE - 12, y + 11, 4, 22);
      }

      // Glowing brass lock plate + keyhole
      ctx.fillStyle = PALETTE.keyShade;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.doorKeyhole;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#1b140d';
      ctx.beginPath();
      ctx.arc(cx, cy - 1.2, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 1.2, cy - 0.5, 2.4, 4.2);
      ctx.restore();
    }

    // Pass 5: Hover highlight & queued walk path breadcrumbs
    if (world.screen === 'play') {
      if (world.hoverTile && isTileVisibleForClick(world, world.hoverTile.col, world.hoverTile.row)) {
        const hx = world.hoverTile.col * TILE_SIZE;
        const hy = world.hoverTile.row * TILE_SIZE;
        ctx.strokeStyle = 'rgba(255, 204, 108, 0.55)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, hx + 4, hy + 4, TILE_SIZE - 8, TILE_SIZE - 8, 6);
        ctx.stroke();
      }

      if (world.player.pathQueue.length > 0) {
        ctx.fillStyle = 'rgba(255, 204, 108, 0.5)';
        for (let i = 0; i < world.player.pathQueue.length; i += 1) {
          const step = world.player.pathQueue[i];
          const sx = (step.col + 0.5) * TILE_SIZE;
          const sy = (step.row + 0.5) * TILE_SIZE;
          const isLast = i === world.player.pathQueue.length - 1;
          ctx.beginPath();
          ctx.arc(sx, sy, isLast ? 4.5 : 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Pass 6: Gems (glowing faceted teal crystals)
    for (const gem of world.gems) {
      if (gem.collected) continue;
      if (gem.col < startCol || gem.col > endCol || gem.row < startRow || gem.row > endRow) continue;

      const bob = Math.sin(world.animTime * 3.8 + gem.id * 1.7) * 2.5;
      const cx = (gem.col + 0.5) * TILE_SIZE;
      const cy = (gem.row + 0.5) * TILE_SIZE + bob;

      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18);
      glow.addColorStop(0, PALETTE.gemGlow);
      glow.addColorStop(1, 'rgba(42, 232, 214, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();

      // Diamond body
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx + 8, cy);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 8, cy);
      ctx.closePath();
      ctx.fillStyle = PALETTE.gemMid;
      ctx.fill();
      ctx.strokeStyle = PALETTE.gemBright;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Top highlight facet
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7.5);
      ctx.lineTo(cx + 4, cy - 1);
      ctx.lineTo(cx, cy + 2);
      ctx.lineTo(cx - 4, cy - 1);
      ctx.closePath();
      ctx.fillStyle = PALETTE.gemBright;
      ctx.fill();
    }

    // Pass 7: Keys (gleaming brass skeleton keys)
    for (const key of world.keys) {
      if (key.collected) continue;
      if (key.col < startCol || key.col > endCol || key.row < startRow || key.row > endRow) continue;

      const bob = Math.sin(world.animTime * 4.2 + key.id * 2.1) * 2.5;
      const cx = (key.col + 0.5) * TILE_SIZE;
      const cy = (key.row + 0.5) * TILE_SIZE + bob;

      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 19);
      glow.addColorStop(0, 'rgba(255, 206, 84, 0.42)');
      glow.addColorStop(1, 'rgba(255, 206, 84, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 19, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.35 + Math.sin(world.animTime * 2.4 + key.id) * 0.12);
      ctx.strokeStyle = PALETTE.keyGold;
      ctx.fillStyle = PALETTE.keyBright;
      ctx.lineWidth = 2.6;

      // Key bow
      ctx.beginPath();
      ctx.arc(-6, 0, 4.8, 0, Math.PI * 2);
      ctx.stroke();

      // Shaft & teeth
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(5.5, 0);
      ctx.lineTo(5.5, 4.5);
      ctx.moveTo(9, 0);
      ctx.lineTo(9, 3.6);
      ctx.stroke();
      ctx.restore();
    }

    // Pass 8: Player (the Lantern-Bearer)
    {
      const vis = getPlayerVisualPos(world);
      const cx = (vis.col + 0.5) * TILE_SIZE;
      const cy = (vis.row + 0.5) * TILE_SIZE;
      const fx = world.player.facingX;
      const fy = world.player.facingY;
      const flicker = 1 + Math.sin(world.animTime * 10.5) * 0.08 + Math.sin(world.animTime * 17.3) * 0.04;

      // Soft foot shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cloak body
      ctx.fillStyle = PALETTE.cloakOuter;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.cloakTrim;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Hood & head highlight
      ctx.fillStyle = PALETTE.hoodLight;
      ctx.beginPath();
      ctx.arc(cx - fx * 1.5, cy - 2 - fy * 1.5, 7, 0, Math.PI * 2);
      ctx.fill();

      // Held brass lantern extended in facing direction
      const lx = cx + fx * 12 + (-fy * 4);
      const ly = cy + fy * 12 + (fx * 4);

      const lanternHalo = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18 * flicker);
      lanternHalo.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
      lanternHalo.addColorStop(0.45, 'rgba(255, 178, 66, 0.45)');
      lanternHalo.addColorStop(1, 'rgba(255, 130, 32, 0)');
      ctx.fillStyle = lanternHalo;
      ctx.beginPath();
      ctx.arc(lx, ly, 18 * flicker, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.lanternAmber;
      ctx.beginPath();
      ctx.arc(lx, ly, 4.4 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.lanternCore;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass 9: Stone walls (rendered crisply with top bevel & bottom cliff edge for instant readability)
    for (let row = startRow; row <= endRow; row += 1) {
      for (let col = startCol; col <= endCol; col += 1) {
        const idx = cellIndex(world.cols, col, row);
        if (world.grid[idx] !== TILE.WALL) continue;

        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        const hasFloorBelow =
          row + 1 < world.rows && world.grid[cellIndex(world.cols, col, row + 1)] === TILE.FLOOR;
        const hasFloorAbove =
          row - 1 >= 0 && world.grid[cellIndex(world.cols, col, row - 1)] === TILE.FLOOR;
        const hasFloorLeft =
          col - 1 >= 0 && world.grid[cellIndex(world.cols, col - 1, row)] === TILE.FLOOR;
        const hasFloorRight =
          col + 1 < world.cols && world.grid[cellIndex(world.cols, col + 1, row)] === TILE.FLOOR;

        // Main stone block top
        ctx.fillStyle = (col + row) % 2 === 0 ? PALETTE.wallTop : PALETTE.wallTopAlt;
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Front dark stone cliff-face when wall sits above a corridor
        if (hasFloorBelow) {
          ctx.fillStyle = PALETTE.wallFace;
          ctx.fillRect(x, y + TILE_SIZE - 9, TILE_SIZE, 9);
          ctx.fillStyle = PALETTE.wallHighlight;
          ctx.fillRect(x, y + TILE_SIZE - 10, TILE_SIZE, 1.5);
        }

        // Crisp bevel highlights on edges bordering open corridors
        ctx.fillStyle = PALETTE.wallHighlight;
        if (hasFloorAbove) ctx.fillRect(x, y, TILE_SIZE, 2);
        if (hasFloorLeft) ctx.fillRect(x, y, 2, TILE_SIZE);
        if (hasFloorRight) ctx.fillRect(x + TILE_SIZE - 2, y, 2, TILE_SIZE);

        // Subtle stone brick mortar seams
        ctx.strokeStyle = PALETTE.wallMortar;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        ctx.beginPath();
        ctx.moveTo(x + 2, y + TILE_SIZE * 0.45);
        ctx.lineTo(x + TILE_SIZE - 2, y + TILE_SIZE * 0.45);
        ctx.moveTo(x + TILE_SIZE * ((row % 2 === 0) ? 0.5 : 0.35), y + 2);
        ctx.lineTo(x + TILE_SIZE * ((row % 2 === 0) ? 0.5 : 0.35), y + TILE_SIZE * 0.45);
        ctx.stroke();
      }
    }

    // Pass 10: Particles & floating callouts
    for (const pt of world.particles) {
      const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const toast of world.toasts) {
      const alpha = Math.max(0, Math.min(1, toast.life / toast.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(8, 11, 19, 0.8)';
      ctx.fillText(toast.text, toast.x + 1, toast.y + 1);
      ctx.fillStyle = toast.color;
      ctx.fillText(toast.text, toast.x, toast.y);
      ctx.restore();
    }
  }

  function drawFogOfWar(world, view) {
    const fw = fogCanvas.width;
    const fh = fogCanvas.height;

    const vis = getPlayerVisualPos(world);
    const fx = world.player.facingX;
    const fy = world.player.facingY;
    const playerScreenX = (vis.col + 0.5) * TILE_SIZE + fx * 8 - world.camera.x;
    const playerScreenY = (vis.row + 0.5) * TILE_SIZE + fy * 8 - world.camera.y;

    const flicker = 1 + Math.sin(world.animTime * 6.8) * 0.025 + Math.sin(world.animTime * 13.7) * 0.015;
    const lightRadius = LANTERN_RADIUS_TILES * TILE_SIZE * flicker;

    // 1. Fill offscreen fog layer with deep night darkness
    fogCtx.globalCompositeOperation = 'source-over';
    fogCtx.clearRect(0, 0, fw, fh);
    fogCtx.fillStyle = 'rgba(6, 9, 17, 0.965)';
    fogCtx.fillRect(0, 0, fw, fh);

    // 2. Carve out smooth warm lantern visibility around the player
    fogCtx.globalCompositeOperation = 'destination-out';
    const cutout = fogCtx.createRadialGradient(
      playerScreenX,
      playerScreenY,
      TILE_SIZE * 0.65,
      playerScreenX,
      playerScreenY,
      lightRadius
    );
    cutout.addColorStop(0, 'rgba(0, 0, 0, 1)');
    cutout.addColorStop(0.55, 'rgba(0, 0, 0, 0.92)');
    cutout.addColorStop(0.8, 'rgba(0, 0, 0, 0.45)');
    cutout.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fogCtx.fillStyle = cutout;
    fogCtx.beginPath();
    fogCtx.arc(playerScreenX, playerScreenY, lightRadius, 0, Math.PI * 2);
    fogCtx.fill();

    // 3. Exit gate faint beacon glow when near or when level is completed
    const exitScreenX = (world.exit.col + 0.5) * TILE_SIZE - world.camera.x;
    const exitScreenY = (world.exit.row + 0.5) * TILE_SIZE - world.camera.y;
    const distToExit = Math.hypot(world.exit.col - vis.col, world.exit.row - vis.row);
    if (world.screen === 'complete' || distToExit <= 5.5) {
      const exitRadius = world.screen === 'complete' ? TILE_SIZE * 4.5 : TILE_SIZE * 2.1;
      const exitStrength = world.screen === 'complete' ? 1 : Math.max(0.25, 1 - distToExit / 6.2);
      const exitCut = fogCtx.createRadialGradient(
        exitScreenX,
        exitScreenY,
        4,
        exitScreenX,
        exitScreenY,
        exitRadius
      );
      exitCut.addColorStop(0, `rgba(0, 0, 0, ${exitStrength})`);
      exitCut.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fogCtx.fillStyle = exitCut;
      fogCtx.beginPath();
      fogCtx.arc(exitScreenX, exitScreenY, exitRadius, 0, Math.PI * 2);
      fogCtx.fill();
    }

    // 4. Composite darkness mask over the viewport
    ctx.drawImage(fogCanvas, view.x, view.y);

    // 5. Warm amber torchlight tint bathing the lit region
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const warmTint = ctx.createRadialGradient(
      view.x + playerScreenX,
      view.y + playerScreenY,
      4,
      view.x + playerScreenX,
      view.y + playerScreenY,
      lightRadius * 0.95
    );
    warmTint.addColorStop(0, 'rgba(255, 198, 108, 0.24)');
    warmTint.addColorStop(0.45, 'rgba(255, 150, 52, 0.11)');
    warmTint.addColorStop(1, 'rgba(255, 120, 28, 0)');
    ctx.fillStyle = warmTint;
    ctx.beginPath();
    ctx.arc(view.x + playerScreenX, view.y + playerScreenY, lightRadius * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTrapFlash(world, view) {
    if (world.trapFlash <= 0) return;
    const strength = world.trapFlash / TRAP_FLASH_DURATION;

    ctx.save();
    // Crimson edge vignette warning flash
    const grad = ctx.createRadialGradient(
      view.x + view.width / 2,
      view.y + view.height / 2,
      view.height * 0.22,
      view.x + view.width / 2,
      view.y + view.height / 2,
      view.width * 0.62
    );
    grad.addColorStop(0, 'rgba(232, 48, 66, 0)');
    grad.addColorStop(1, `rgba(232, 48, 66, ${0.46 * strength})`);
    ctx.fillStyle = grad;
    ctx.fillRect(view.x, view.y, view.width, view.height);

    // Crisp warning border pulse
    ctx.strokeStyle = `rgba(255, 92, 104, ${0.85 * strength})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(view.x + 2, view.y + 2, view.width - 4, view.height - 4);
    ctx.restore();
  }

  function drawMinimap(world, view) {
    const maxMapW = 164;
    const maxMapH = 114;
    const cellPx = Math.max(4, Math.min(9, Math.floor(Math.min(maxMapW / world.cols, maxMapH / world.rows))));
    const gridW = world.cols * cellPx;
    const gridH = world.rows * cellPx;
    const padX = 10;
    const padTop = 22;
    const padBottom = 10;
    const boxW = gridW + padX * 2;
    const boxH = gridH + padTop + padBottom;
    const boxX = view.x + view.width - boxW - 14;
    const boxY = view.y + view.height - boxH - 14;

    ctx.save();
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 9);
    ctx.fillStyle = PALETTE.mapBg;
    ctx.fill();
    ctx.strokeStyle = PALETTE.mapBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header label
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textAccent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('MINIMAP', boxX + padX, boxY + 11);

    const originX = boxX + padX;
    const originY = boxY + padTop;

    // Subtle dark canvas inside minimap frame (unexplored cells remain completely blank)
    ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
    ctx.fillRect(originX, originY, gridW, gridH);

    // Draw ONLY visited cells — unexplored cells stay blank
    for (let row = 0; row < world.rows; row += 1) {
      for (let col = 0; col < world.cols; col += 1) {
        const idx = cellIndex(world.cols, col, row);
        if (!world.visited[idx]) continue;

        const mx = originX + col * cellPx;
        const my = originY + row * cellPx;
        const isStart = col === world.entrance.col && row === world.entrance.row;
        const isExit = col === world.exit.col && row === world.exit.row;

        if (isExit) {
          ctx.fillStyle = PALETTE.exitMid;
        } else if (isStart) {
          ctx.fillStyle = PALETTE.mapVisitedStart;
        } else {
          ctx.fillStyle = PALETTE.mapVisited;
        }
        ctx.fillRect(mx, my, cellPx - 0.5, cellPx - 0.5);
      }
    }

    // Show subtle dots on already-visited doors/traps if relevant
    for (const door of world.doors) {
      if (world.visited[cellIndex(world.cols, door.col, door.row)]) {
        ctx.fillStyle = door.unlocked ? PALETTE.keyShade : PALETTE.keyGold;
        ctx.fillRect(
          originX + door.col * cellPx + 1,
          originY + door.row * cellPx + 1,
          Math.max(2, cellPx - 2),
          Math.max(2, cellPx - 2)
        );
      }
    }

    // Pulsing player dot
    const px = originX + (world.player.col + 0.5) * cellPx;
    const py = originY + (world.player.row + 0.5) * cellPx;
    const pulse = 1 + 0.25 * Math.sin(world.animTime * 6.5);
    ctx.fillStyle = 'rgba(255, 196, 84, 0.32)';
    ctx.beginPath();
    ctx.arc(px, py, cellPx * 0.85 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.mapPlayer;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.3, cellPx * 0.45), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawHud(world, isMuted) {
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);

    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, HUD_HEIGHT - 0.5);
    ctx.lineTo(LOGICAL_WIDTH, HUD_HEIGHT - 0.5);
    ctx.stroke();

    // Level pill
    drawRoundedRect(ctx, 14, 10, 98, 34, 8);
    ctx.fillStyle = 'rgba(255, 184, 77, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 184, 77, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = '800 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textAccent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`LEVEL ${world.level}`, 63, 27);

    // Helper for stat blocks
    function drawStat(x, label, value, valueColor = PALETTE.textPrimary) {
      ctx.textAlign = 'left';
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(label, x, 16);

      ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = valueColor;
      ctx.fillText(value, x, 35);
    }

    const timeColor = world.timePenaltyFlash > 0 ? PALETTE.textDanger : PALETTE.textPrimary;
    drawStat(132, 'TIME', formatTime(world.elapsed), timeColor);
    drawStat(244, 'MOVES', String(world.moves));

    // Gems counter with teal crystal icon
    drawMiniGemIcon(ctx, 340, 34, 7);
    drawStat(354, 'GEMS', `${world.gemsCollected} / ${world.gemsTotal}`, PALETTE.textTeal);

    // Keys counter with gold key icon
    drawMiniKeyIcon(ctx, 456, 34, 0.95);
    drawStat(472, 'KEYS', String(world.player.keys), PALETTE.keyGold);

    // Best time for current level
    const best = world.bestTimes[String(world.level)];
    drawStat(544, `BEST (LV ${world.level})`, best !== undefined ? formatTime(best) : '--:--.-', PALETTE.textGreen);

    // Subtle hotkey hints
    ctx.textAlign = 'right';
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText('P Pause  ·  R Restart', MUTE_BUTTON_RECT.x - 16, 27);

    // Mute button
    const btn = MUTE_BUTTON_RECT;
    drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 7);
    ctx.fillStyle = isMuted ? 'rgba(232, 72, 85, 0.16)' : 'rgba(255, 194, 92, 0.12)';
    ctx.fill();
    ctx.strokeStyle = isMuted ? 'rgba(232, 72, 85, 0.5)' : 'rgba(255, 194, 92, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isMuted ? PALETTE.textDanger : PALETTE.textPrimary;
    ctx.fillText(isMuted ? 'M: MUTED' : 'M: SOUND', btn.x + btn.w / 2, btn.y + btn.h / 2 + 0.5);

    ctx.restore();
  }

  function drawTitleOverlay(world) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 10, 18, 0.58)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const cardW = 580;
    const cardH = 446;
    const cardX = (LOGICAL_WIDTH - cardW) / 2;
    const cardY = (LOGICAL_HEIGHT - cardH) / 2;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing lantern emblem
    drawLanternEmblem(ctx, LOGICAL_WIDTH / 2, cardY + 52, 1.12, world.animTime);

    // Title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 38px Georgia, "Times New Roman", serif';
    ctx.fillStyle = PALETTE.textAccent;
    ctx.fillText('LANTERN MAZE', LOGICAL_WIDTH / 2, cardY + 114);

    ctx.font = '500 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      'Explore the dark stone labyrinth by torchlight and reach the glowing exit gate.',
      LOGICAL_WIDTH / 2,
      cardY + 144
    );

    // Divider
    ctx.strokeStyle = 'rgba(255, 184, 77, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cardX + 36, cardY + 168);
    ctx.lineTo(cardX + cardW - 36, cardY + 168);
    ctx.stroke();

    // How-to-play legend (2 clean columns)
    const leftX = cardX + 54;
    const rightX = cardX + cardW / 2 + 22;
    const row1Y = cardY + 204;
    const row2Y = cardY + 244;
    const row3Y = cardY + 284;

    ctx.textAlign = 'left';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';

    // Row 1 Left: Gems
    drawMiniGemIcon(ctx, leftX, row1Y, 7);
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText('Teal Gems — collect for rating', leftX + 18, row1Y);

    // Row 1 Right: Keys & Locked Doors
    drawMiniKeyIcon(ctx, rightX, row1Y, 0.9);
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText('Keys — unlock barred doors', rightX + 18, row1Y);

    // Row 2 Left: Traps
    ctx.fillStyle = PALETTE.trapCore;
    ctx.beginPath();
    ctx.arc(leftX, row2Y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText('Floor Traps — avoid (+4s penalty)', leftX + 18, row2Y);

    // Row 2 Right: Exit Gate
    ctx.fillStyle = PALETTE.exitMid;
    ctx.beginPath();
    ctx.arc(rightX, row2Y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText('Glowing Gate — clears level', rightX + 18, row2Y);

    // Row 3: Controls box
    drawRoundedRect(ctx, cardX + 36, row3Y - 14, cardW - 72, 48, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText(
      'Move: Arrow Keys / WASD  ·  or Click any lit floor tile to walk there',
      LOGICAL_WIDTH / 2,
      row3Y + 1
    );
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText('P Pause   ·   R Restart   ·   M Mute', LOGICAL_WIDTH / 2, row3Y + 21);

    // Best time line
    const bestLv1 = world.bestTimes['1'];
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = bestLv1 !== undefined ? PALETTE.textGreen : PALETTE.textMuted;
    ctx.fillText(
      bestLv1 !== undefined
        ? `BEST LEVEL 1 TIME: ${formatTime(bestLv1)}`
        : 'BEST LEVEL 1 TIME: --:--.-',
      LOGICAL_WIDTH / 2,
      cardY + 346
    );

    // Start CTA button
    const pulse = 0.85 + 0.15 * Math.sin(world.animTime * 4.0);
    const btnW = 310;
    const btnH = 48;
    const btnX = (LOGICAL_WIDTH - btnW) / 2;
    const btnY = cardY + 372;

    drawRoundedRect(ctx, btnX, btnY, btnW, btnH, 10);
    ctx.fillStyle = `rgba(255, 178, 66, ${0.22 * pulse})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 194, 92, ${0.7 + 0.3 * pulse})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '800 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.lanternCore;
    ctx.fillText('PRESS SPACE OR CLICK TO PLAY', LOGICAL_WIDTH / 2, btnY + btnH / 2 + 1);

    ctx.restore();
  }

  function drawPauseOverlay(world) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 9, 17, 0.68)';
    ctx.fillRect(0, HUD_HEIGHT, LOGICAL_WIDTH, LOGICAL_HEIGHT - HUD_HEIGHT);

    const cardW = 390;
    const cardH = 228;
    const cardX = (LOGICAL_WIDTH - cardW) / 2;
    const cardY = HUD_HEIGHT + (LOGICAL_HEIGHT - HUD_HEIGHT - cardH) / 2;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 28px Georgia, "Times New Roman", serif';
    ctx.fillStyle = PALETTE.textAccent;
    ctx.fillText('PAUSED', LOGICAL_WIDTH / 2, cardY + 46);

    ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      `Level ${world.level}  ·  ${formatTime(world.elapsed)}  ·  ${world.gemsCollected}/${world.gemsTotal} Gems`,
      LOGICAL_WIDTH / 2,
      cardY + 90
    );

    const btnW = 260;
    const btnH = 42;
    const btnX = (LOGICAL_WIDTH - btnW) / 2;
    const btnY = cardY + 124;
    drawRoundedRect(ctx, btnX, btnY, btnW, btnH, 9);
    ctx.fillStyle = 'rgba(255, 184, 77, 0.2)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.textAccent;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.lanternCore;
    ctx.fillText('PRESS P OR CLICK TO RESUME', LOGICAL_WIDTH / 2, btnY + btnH / 2 + 1);

    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText('R — Restart Level   ·   M — Toggle Mute', LOGICAL_WIDTH / 2, cardY + 194);

    ctx.restore();
  }

  function drawCompleteOverlay(world) {
    const rating = world.rating || { stars: 2, grade: 'A', label: 'Swift Explorer' };

    ctx.save();
    ctx.fillStyle = 'rgba(6, 9, 17, 0.62)';
    ctx.fillRect(0, HUD_HEIGHT, LOGICAL_WIDTH, LOGICAL_HEIGHT - HUD_HEIGHT);

    const cardW = 486;
    const cardH = 382;
    const cardX = (LOGICAL_WIDTH - cardW) / 2;
    const cardY = HUD_HEIGHT + (LOGICAL_HEIGHT - HUD_HEIGHT - cardH) / 2;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(116, 245, 138, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 28px Georgia, "Times New Roman", serif';
    ctx.fillStyle = PALETTE.exitBright;
    ctx.fillText(`LEVEL ${world.level} COMPLETE`, LOGICAL_WIDTH / 2, cardY + 42);

    // 3 Rating stars
    const starY = cardY + 90;
    drawStar(ctx, LOGICAL_WIDTH / 2 - 44, starY, 16, 7, rating.stars >= 1);
    drawStar(ctx, LOGICAL_WIDTH / 2, starY - 5, 19, 8.5, rating.stars >= 2);
    drawStar(ctx, LOGICAL_WIDTH / 2 + 44, starY, 16, 7, rating.stars >= 3);

    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.textAccent;
    ctx.fillText(`RANK ${rating.grade} — ${rating.label.toUpperCase()}`, LOGICAL_WIDTH / 2, cardY + 128);

    // Stats table
    const tableX = cardX + 42;
    const tableW = cardW - 84;
    const tableY = cardY + 150;
    const rowH = 32;

    const best = world.bestTimes[String(world.level)];
    const rows = [
      {
        label: 'Time',
        value: formatTime(world.elapsed),
        badge: world.isNewBest ? 'NEW BEST!' : null,
        color: PALETTE.textPrimary,
      },
      {
        label: `Best Time (Level ${world.level})`,
        value: best !== undefined ? formatTime(best) : formatTime(world.elapsed),
        color: PALETTE.textGreen,
      },
      {
        label: 'Moves',
        value: String(world.moves),
        color: PALETTE.textPrimary,
      },
      {
        label: 'Gems Collected',
        value: `${world.gemsCollected} / ${world.gemsTotal}`,
        color: PALETTE.textTeal,
      },
      {
        label: 'Traps Triggered',
        value: world.trapsHit === 0 ? 'None' : `${world.trapsHit} (+${world.trapsHit * 4}s)`,
        color: world.trapsHit === 0 ? PALETTE.textGreen : PALETTE.textDanger,
      },
    ];

    rows.forEach((row, i) => {
      const y = tableY + i * rowH;
      if (i % 2 === 0) {
        drawRoundedRect(ctx, tableX, y, tableW, rowH - 3, 6);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(row.label, tableX + 12, y + (rowH - 3) / 2);

      ctx.textAlign = 'right';
      ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = row.color;
      ctx.fillText(row.value, tableX + tableW - 12, y + (rowH - 3) / 2);

      if (row.badge) {
        ctx.font = '800 10px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = PALETTE.exitBright;
        ctx.fillText(row.badge, tableX + tableW - 86, y + (rowH - 3) / 2);
      }
    });

    // Next level button
    const btnW = 320;
    const btnH = 44;
    const btnX = (LOGICAL_WIDTH - btnW) / 2;
    const btnY = cardY + 322;
    drawRoundedRect(ctx, btnX, btnY, btnW, btnH, 10);
    ctx.fillStyle = 'rgba(104, 235, 130, 0.2)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.exitMid;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.exitBright;
    ctx.fillText(`SPACE OR CLICK FOR LEVEL ${world.level + 1}`, LOGICAL_WIDTH / 2, btnY + btnH / 2 + 1);

    ctx.restore();
  }

  function render(world, { isMuted = false } = {}) {
    ctx.save();
    ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);

    // Letterbox backdrop
    ctx.fillStyle = PALETTE.bgDeep;
    ctx.fillRect(0, 0, layout.cssWidth, layout.cssHeight);

    // Logical playfield transform
    ctx.translate(layout.offsetX, layout.offsetY);
    ctx.scale(layout.scale, layout.scale);

    // Clip to logical frame
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.clip();

    const view = getViewportBounds();

    // Maze viewport
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.width, view.height);
    ctx.clip();

    ctx.fillStyle = PALETTE.bgVoid;
    ctx.fillRect(view.x, view.y, view.width, view.height);

    ctx.save();
    ctx.translate(view.x - world.camera.x, view.y - world.camera.y);
    drawMazeFloorsAndWalls(world, view);
    ctx.restore();

    drawFogOfWar(world, view);
    drawTrapFlash(world, view);

    if (world.screen !== 'title') {
      drawMinimap(world, view);
    }
    ctx.restore();

    // Top HUD bar
    drawHud(world, isMuted);

    // Screen overlays
    if (world.screen === 'title') {
      drawTitleOverlay(world);
    } else if (world.screen === 'paused') {
      drawPauseOverlay(world);
    } else if (world.screen === 'complete') {
      drawCompleteOverlay(world);
    }

    ctx.restore();
  }

  resize();

  return {
    resize,
    render,
    clientToLogical,
    logicalToTile,
  };
}
