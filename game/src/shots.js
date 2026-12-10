// When the Mountain Calls — screenshot scenes behind ?shot=start|play|return|end.
// Each scene plays the real rules forward from a fresh world for a fixed
// purpose, steered by a small autopilot that pathfinds with BFS, so every
// frame is what a short game really looks like and the same seed always
// gives the same frame. No scene is posed: the autopilot only presses the
// same keys a player would.
import { T, GEAR } from './config.js';
import { regionAt } from './map.js';
import { dist } from './entities.js';

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

/** Cost of stepping on a tile for the autopilot (ice hurts without crampons). */
function stepCost(game, x, y) {
  const t = game.tileAt(x, y);
  if (t === T.ICE && !game.player.gear.has(GEAR.CRAMPONS)) return 6;
  if (t === T.STREAM) return 2;
  return 1;
}

/**
 * Cheapest path from the player to (tx, ty) over tiles the player can walk.
 * Enemies block the path unless they stand on the target itself.
 * Returns an array of {x, y} steps (without the start), or null.
 */
export function findPath(game, tx, ty) {
  const start = { x: game.player.x, y: game.player.y };
  if (start.x === tx && start.y === ty) return [];
  const key = (x, y) => `${x},${y}`;
  const cost = new Map([[key(start.x, start.y), 0]]);
  const prev = new Map();
  const open = [{ ...start, c: 0 }];
  const seen = new Set();
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i += 1) if (open[i].c < open[bi].c) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (seen.has(key(cur.x, cur.y))) continue;
    seen.add(key(cur.x, cur.y));
    if (cur.x === tx && cur.y === ty) {
      const path = [];
      let k = key(tx, ty);
      while (k !== key(start.x, start.y)) {
        const [px, py] = k.split(',').map(Number);
        path.unshift({ x: px, y: py });
        k = prev.get(k);
      }
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!game.walkableForPlayer(nx, ny)) continue;
      const isTarget = nx === tx && ny === ty;
      const enemy = game.enemyAt(nx, ny);
      if (enemy && !isTarget) continue;
      if (game.curseStoneAt(nx, ny) && !isTarget) continue;
      if (game.isRelicTile(nx, ny) && !isTarget) continue;
      const nc = cur.c + stepCost(game, nx, ny);
      const k = key(nx, ny);
      if (nc < (cost.get(k) ?? Infinity)) {
        cost.set(k, nc);
        prev.set(k, key(cur.x, cur.y));
        open.push({ x: nx, y: ny, c: nc });
      }
    }
  }
  return null;
}

/** Walk one step along the path, fighting anything in the way. */
function followPath(game, path) {
  if (!path || path.length === 0) return 'blocked';
  const next = path[0];
  return game.move(next.x - game.player.x, next.y - game.player.y);
}

/** Nearest living enemy of a type, by path length. */
function nearestEnemy(game, type) {
  let best = null;
  let bestLen = Infinity;
  for (const e of game.map.enemies) {
    if (e.hp <= 0 || e.left) continue;
    if (type && e.type !== type) continue;
    const path = findPath(game, e.x, e.y);
    if (path && path.length < bestLen) {
      bestLen = path.length;
      best = e;
    }
  }
  return best;
}

/** Nearest un-taken item of a kind, by path length. */
function nearestItem(game, kind) {
  let best = null;
  let bestLen = Infinity;
  for (const item of game.map.items) {
    if (item.taken) continue;
    if (kind && item.kind !== kind) continue;
    const path = findPath(game, item.x, item.y);
    if (path && path.length < bestLen) {
      bestLen = path.length;
      best = item;
    }
  }
  return best;
}

/** One autopilot turn toward a target tile. Handles a wolf choice by feeding. */
function stepTo(game, tx, ty, feedWolf) {
  if (game.screen === 'choice') {
    game.choose(feedWolf && game.player.meat > 0 ? 't' : 'a');
    return 'choice';
  }
  if (game.screen !== 'play') return game.screen;
  const path = findPath(game, tx, ty);
  if (!path) return 'blocked';
  return followPath(game, path);
}

/** Drive the game until `done(game)` or the turn cap. Returns turns driven. */
function drive(game, done, cap, feedWolf = true) {
  let n = 0;
  while (n < cap && (game.screen === 'play' || game.screen === 'choice') && !done(game)) {
    // A wolf offering a choice gets an answer first.
    if (game.screen === 'choice') {
      game.choose(feedWolf && game.player.meat > 0 ? 't' : 'a');
      n += 1;
      continue;
    }
    // A hostile standing next to you gets fought, not walked away from:
    // standing still while wolves chew is how climbers die.
    const adjacent = game.map.enemies.find(
      (e) => e.hp > 0 && !e.left && dist(e.x, e.y, game.player.x, game.player.y) <= 1,
    );
    if (adjacent) {
      stepTo(game, adjacent.x, adjacent.y, feedWolf);
      n += 1;
      continue;
    }
    // Heal when hurt and able: a careful climber, not a reckless one.
    if (game.player.hp <= 12) {
      if (game.player.rations > 0) { game.eat(); n += 1; continue; }
      if (game.player.herbs > 0) { game.useHerb(); n += 1; continue; }
    }
    // Pick the next job: gear first, then the clue, then the quest goal.
    let target = null;
    const need = [GEAR.ROPE, GEAR.CRAMPONS, GEAR.LANTERN, GEAR.CLOAK];
    for (const kind of need) {
      if (!game.player.gear.has(kind)) {
        const item = nearestItem(game, kind);
        if (item) { target = item; break; }
      }
    }
    if (!target && !game.clueFound) {
      const clue = game.map.features.clue;
      target = { x: clue.x, y: clue.y };
    }
    if (!target) {
      if (game.questId === 'relic') target = game.map.features.relic || game.map.features.shrine;
      else if (game.questId === 'curse') {
        const stone = (game.map.features.curseStones || []).find((s) => !s.broken);
        target = stone || game.map.features.trailhead;
      } else {
        const beast = game.map.enemies.find((e) => e.type === 'beast' && e.hp > 0);
        target = beast || game.map.features.trailhead;
      }
    }
    if (!target) break;
    const moved = stepTo(game, target.x, target.y, feedWolf);
    if (moved === 'blocked') {
      // Something unpathable stands in the way: attack it if it is a creature.
      const path = findPath(game, target.x, target.y);
      if (!path) break;
    }
    n += 1;
  }
  return n;
}

/**
 * Set `game` to the named scene (start, play, return or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, game) {
  if (name === 'start' || !name) {
    return { screen: 'title', turns: 0 };
  }
  game.start();
  if (name === 'play') {
    // Walk to the clue, then walk into the nearest wolf with meat in hand:
    // the frame shows the ordinary encounter and its real choice. Stop at
    // the first wolf that is fed or fought: one encounter is the shot.
    drive(game, () => game.clueFound, 500);
    let wolf = nearestEnemy(game, 'wolf');
    let guard = 0;
    let fought = false;
    while (wolf && game.screen === 'play' && guard < 150 && !fought) {
      if (game.player.meat <= 0) {
        const meat = nearestItem(game, GEAR.MEAT);
        if (!meat) break;
        stepTo(game, meat.x, meat.y, true);
      } else {
        const killsBefore = game.player.kills;
        stepTo(game, wolf.x, wolf.y, true);
        if (game.screen === 'choice') break;
        if (game.player.kills > killsBefore) fought = true;
      }
      wolf = nearestEnemy(game, 'wolf');
      guard += 1;
    }
    return { screen: game.screen, turns: game.turns };
  }
  if (name === 'return') {
    // Finish the quest properly, then take the first steps home: the frame
    // shows the changed pass, the storm and the banner.
    drive(game, () => game.questDone, 1500);
    if (!game.questDone) return { screen: game.screen, turns: game.turns };
    const th = game.map.features.trailhead;
    let steps = 0;
    let guard = 0;
    while (game.screen === 'play' && steps < 8 && guard < 200) {
      stepTo(game, th.x, th.y, true);
      steps += 1;
      guard += 1;
    }
    return { screen: game.screen, turns: game.turns };
  }
  if (name === 'end') {
    // A hurried climber: always close with the nearest creature, never eat,
    // never step back. The run ends, and the frame reports how.
    let guard = 0;
    while ((game.screen === 'play' || game.screen === 'choice') && guard < 3000) {
      if (game.screen === 'choice') {
        game.choose('a');
        guard += 1;
        continue;
      }
      const foe = nearestEnemy(game, null);
      if (!foe) break;
      stepTo(game, foe.x, foe.y, false);
      guard += 1;
    }
    return { screen: game.screen, turns: game.turns };
  }
  return { screen: game.screen, turns: game.turns };
}

export { drive, nearestEnemy, nearestItem };
