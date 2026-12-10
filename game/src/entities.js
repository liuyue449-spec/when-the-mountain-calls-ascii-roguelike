// When the Mountain Calls — creatures and combat.
// Bump to attack. Enemies take their turn after yours, closing in when they
// can see you. Wolves are the game's real choice: with dried meat you may
// feed one instead of fighting it.
import { ENEMIES, PLAYER_ATTACK } from './config.js';
import { damage } from './rng.js';

export function enemyDef(type) {
  return ENEMIES[type];
}

/** An enemy's display glyph. */
export function enemyGlyph(type) {
  return ENEMIES[type].glyph;
}

/** Resolve one player attack against an enemy. Returns the damage dealt. */
export function playerAttack(rng, enemy) {
  const dmg = damage(rng, PLAYER_ATTACK);
  enemy.hp -= dmg;
  return dmg;
}

/** Resolve one enemy attack against the player. Returns the damage dealt. */
export function enemyAttack(rng, enemy) {
  const def = ENEMIES[enemy.type];
  return damage(rng, def.atk);
}

/** Chebyshev distance: how far apart two tiles are, for sight and pursuit. */
export function dist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/**
 * One step of an enemy toward a target: the neighbouring tile that most
 * shortens the distance, preferring straight lines. Returns {x, y} or null.
 */
export function stepToward(x, y, tx, ty, canEnter) {
  let best = null;
  let bestD = dist(x, y, tx, ty);
  const dirs = [
    [0, -1], [0, 1], [-1, 0], [1, 0],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (!canEnter(nx, ny)) continue;
    const d = dist(nx, ny, tx, ty);
    if (d < bestD) {
      bestD = d;
      best = { x: nx, y: ny };
    }
  }
  return best;
}
