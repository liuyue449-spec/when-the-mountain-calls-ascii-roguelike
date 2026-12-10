// When the Mountain Calls — the browser entry point.
// Reads ?seed= and ?shot= from the URL, wires the keyboard, and redraws the
// canvas after every turn. No network requests: the whole game is local.
import { Game } from './game.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam || String(1 + Math.floor(Math.random() * 999999));
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';

const game = new Game(seed);
window.__mountain = { game, stageShot, seed };

function redraw() {
  draw(ctx, game);
}

if (shot) {
  const staged = stageShot(shot, game);
  window.__shot = staged;
} else if (selftest) {
  // Internal checks, reported on window.__selftest for the test harness.
  const results = { seed, checks: [] };
  const basic = game.selfTest();
  results.checks.push({ name: 'selfTest', ...basic });
  for (const name of ['start', 'play', 'return', 'end']) {
    try {
      const g = new Game(seed);
      const staged = stageShot(name, g);
      results.checks.push({
        name: `shot:${name}`,
        ok: true,
        screen: staged.screen,
        turns: staged.turns,
        questDone: g.questDone,
        returnChanged: g.returnChanged,
        clueFound: g.clueFound,
      });
    } catch (err) {
      results.checks.push({ name: `shot:${name}`, ok: false, error: String(err && err.message || err) });
    }
  }
  window.__selftest = results;
}

redraw();

const KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1],
};

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'Enter') {
    if (game.screen === 'title') game.start();
    event.preventDefault();
    redraw();
    return;
  }
  if (key === 'n' || key === 'N') {
    if (game.screen === 'dead' || game.screen === 'won' || game.screen === 'title') {
      const next = new Game(String(1 + Math.floor(Math.random() * 999999)));
      window.__mountain.game = next;
      // Swap the live game object in place so the loop keeps drawing it.
      Object.keys(game).forEach((k) => delete game[k]);
      Object.assign(game, next);
      redraw();
    }
    return;
  }
  if (game.screen === 'choice') {
    const k = key.toLowerCase();
    if (k === 'a' || k === 't' || k === 'r') game.choose(k);
    event.preventDefault();
    redraw();
    return;
  }
  if (game.screen !== 'play') return;
  if (key === '.') {
    game.wait();
  } else if (key === 'e' || key === 'E') {
    game.eat();
  } else if (key === 'h' || key === 'H') {
    game.useHerb();
  } else if (KEYS[key]) {
    const [dx, dy] = KEYS[key];
    game.move(dx, dy);
  } else {
    return;
  }
  event.preventDefault();
  redraw();
});

// Keep the canvas fresh (storm dimming follows the player as it moves).
window.setInterval(redraw, 500);
