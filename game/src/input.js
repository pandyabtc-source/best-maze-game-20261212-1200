// Keyboard and mouse input controller for Lantern Maze.

import { MUTE_BUTTON_RECT } from './render.js';

const KEY_TO_DIR = {
  ArrowUp: { dx: 0, dy: -1 },
  KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

function pointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function attachInput(canvas, renderer, callbacks) {
  const heldCodes = [];
  let tapBuffer = null;

  function clearDirections() {
    heldCodes.length = 0;
    tapBuffer = null;
  }

  function getActiveDirection() {
    if (tapBuffer) {
      const dir = tapBuffer;
      tapBuffer = null;
      return dir;
    }
    if (heldCodes.length > 0) {
      return KEY_TO_DIR[heldCodes[heldCodes.length - 1]] || null;
    }
    return null;
  }

  function onKeyDown(event) {
    const code = event.code;
    callbacks.onUserGesture();

    if (KEY_TO_DIR[code]) {
      event.preventDefault();
      if (!heldCodes.includes(code)) {
        heldCodes.push(code);
      }
      if (!event.repeat) {
        tapBuffer = KEY_TO_DIR[code];
      }
      return;
    }

    if (code === 'Space' || code === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        callbacks.onPrimaryAction();
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) {
        callbacks.onTogglePause();
      }
      return;
    }

    if (code === 'KeyR') {
      event.preventDefault();
      if (!event.repeat) {
        clearDirections();
        callbacks.onRestart();
      }
      return;
    }

    if (code === 'KeyM') {
      event.preventDefault();
      if (!event.repeat) {
        callbacks.onToggleMute();
      }
    }
  }

  function onKeyUp(event) {
    const idx = heldCodes.indexOf(event.code);
    if (idx !== -1) {
      heldCodes.splice(idx, 1);
    }
  }

  function onBlur() {
    clearDirections();
  }

  function onMouseMove(event) {
    const logical = renderer.clientToLogical(event.clientX, event.clientY);
    callbacks.onHoverLogical(logical.x, logical.y);
  }

  function onMouseLeave() {
    callbacks.onHoverLogical(-1, -1);
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    callbacks.onUserGesture();

    const logical = renderer.clientToLogical(event.clientX, event.clientY);
    if (pointInRect(logical.x, logical.y, MUTE_BUTTON_RECT)) {
      callbacks.onToggleMute();
      return;
    }

    callbacks.onClickLogical(logical.x, logical.y);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    getActiveDirection,
    clearDirections,
    detach() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseleave', onMouseLeave);
      canvas.removeEventListener('mousedown', onMouseDown);
    },
  };
}
