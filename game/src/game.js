// When the Mountain Calls — the game itself.
// One Game owns the seeded world, the turn loop and the run's story:
// nine regions, one quest, gear that gates danger, and a pass that changes
// on the way back. Keyboard turns only; every roll comes from the seed.
import {
  T, GEAR, COLORS, PLAYER_MAX_HP, PLAYER_ATTACK, REGION_NAMES,
  TRAILHEAD_REGION, SUMMIT_REGION, CLUE_REGION, ENEMIES,
} from './config.js';
import { buildMap, regionAt, reachable, regionCenter } from './map.js';
import { questForSeed, questDef, clueText, rumourText, RETURN_CHANGE } from './quest.js';
import { makeGameRng, damage, int } from './rng.js';
import { enemyAttack, playerAttack, stepToward, dist } from './entities.js';

const HOSTILE = new Set(['wolf', 'wraith', 'troll', 'beast']);
const ENEMY_TERRAIN = new Set([T.FLOOR, T.SCREE, T.SNOW, T.DOOR, T.SHRINE]);

export class Game {
  constructor(seedText) {
    this.seedText = String(seedText);
    this.seedNumber = Number(this.seedText.replace(/[^0-9]/g, '')) || 1;
    this.rng = makeGameRng(this.seedText);
    this.questId = questForSeed(this.seedNumber);
    this.quest = questDef(this.questId);
    this.map = buildMap(this.rng, this.questId);
    const th = this.map.features.trailhead;
    this.player = {
      x: th.x, y: th.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP,
      gear: new Set(), meat: 0, rations: 2, herbs: 0,
      kills: 0, regionsVisited: new Set([TRAILHEAD_REGION]),
      lastRegion: TRAILHEAD_REGION,
    };
    this.turns = 0;
    this.screen = 'title'; // title | play | choice | dead | won
    this.log = [
      `Seed ${this.seedText} — ${this.quest.name}.`,
      rumourText(this.questId),
      'Find the tablet at the mountain\'s heart (region 5). It tells the truth.',
      'Arrows / WASD to move. Bump a creature to attack. . waits. E eats, H uses a herb.',
    ];
    this.clueFound = false;
    this.questDone = false;
    this.questDoneTurn = 0;
    this.returnChanged = false;
    this.storm = false;
    this.choice = null; // { enemy, fromX, fromY } while a wolf offers a choice
    this.deathCause = null;
    this.outcome = null;
    this.rubble = new Set(); // avalanche-blocked tiles, drawn as %
    this.newPass = new Set(); // new gap tiles carved by the return change
    this.killsByType = {};
    this.gearFound = [];
  }

  // ---- board queries ----

  tileAt(x, y) {
    if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) return T.ROCK;
    return this.map.tiles[y][x];
  }

  enemyAt(x, y) {
    return this.map.enemies.find((e) => e.x === x && e.y === y && e.hp > 0) || null;
  }

  itemAt(x, y) {
    return this.map.items.find((i) => i.x === x && i.y === y && !i.taken) || null;
  }

  curseStoneAt(x, y) {
    const stones = this.map.features.curseStones || [];
    return stones.find((s) => s.x === x && s.y === y && !s.broken) || null;
  }

  isRelicTile(x, y) {
    const r = this.map.features.relic;
    return !!r && r.x === x && r.y === y && !this.hasRelic;
  }

  get hasRelic() {
    return this.player.gear.has('relic');
  }

  get region() {
    return this.player.lastRegion || TRAILHEAD_REGION;
  }

  get regionName() {
    return REGION_NAMES[this.region] || 'The Pass';
  }

  get gearList() {
    const g = [...this.player.gear].filter((k) => k !== 'relic');
    if (this.hasRelic) g.push('Sunken Relic');
    return g;
  }

  walkableForPlayer(x, y) {
    const t = this.tileAt(x, y);
    if (t === T.ROCK || t === T.PINE) return false;
    if (this.rubble.has(`${x},${y}`)) return false;
    if (t === T.CHASM) return this.player.gear.has(GEAR.ROPE);
    return true;
  }

  walkableForEnemy(x, y) {
    const t = this.tileAt(x, y);
    if (!ENEMY_TERRAIN.has(t)) return false;
    if (this.rubble.has(`${x},${y}`)) return false;
    return true;
  }

  addLog(msg) {
    this.log.push(msg);
    if (this.log.length > 40) this.log.shift();
  }

  // ---- flow ----

  start() {
    if (this.screen !== 'title') return;
    this.screen = 'play';
    this.addLog('You shoulder your pack and step onto the trail.');
  }

  newGame(seedText) {
    const fresh = new Game(seedText);
    Object.assign(this, fresh);
  }

  // ---- player actions ----

  /** Try to move the player by (dx, dy). Returns an event string for the UI. */
  move(dx, dy) {
    if (this.screen !== 'play' || this.choice) return 'blocked';
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;

    const enemy = this.enemyAt(nx, ny);
    if (enemy) {
      if (enemy.type === 'wolf' && this.player.meat > 0) {
        this.choice = { enemy, fromX: this.player.x, fromY: this.player.y };
        this.screen = 'choice';
        this.addLog('A grey wolf bars the trail, hackles up. It smells your dried meat.');
        return 'choice';
      }
      return this.attack(enemy);
    }

    const stone = this.curseStoneAt(nx, ny);
    if (stone) {
      stone.broken = true;
      this.addLog('You shatter a curse-stone. Cold light spills out and dies.');
      this.spawnWraithNear(nx, ny);
      this.afterPlayerTurn('shatter');
      this.checkQuestDone();
      return 'shatter';
    }

    if (this.isRelicTile(nx, ny)) {
      if (!this.player.gear.has(GEAR.LANTERN)) {
        this.addLog('Something glints in the dark shrine — too dark to find it. You need a lantern.');
        return 'blocked';
      }
      this.player.gear.add('relic');
      this.gearFound.push('Sunken Relic');
      this.addLog('You lift the Sunken Relic from the shrine. The mountain shudders.');
      this.player.x = nx;
      this.player.y = ny;
      this.afterPlayerTurn('relic');
      this.checkQuestDone();
      return 'relic';
    }

    if (!this.walkableForPlayer(nx, ny)) {
      const t = this.tileAt(nx, ny);
      if (t === T.CHASM) this.addLog('A chasm gapes in the pass. You need a rope to cross.');
      else if (this.rubble.has(`${nx},${ny}`)) this.addLog('Avalanche rubble blocks the way. The old road is gone.');
      return 'blocked';
    }

    this.player.x = nx;
    this.player.y = ny;
    const tile = this.tileAt(nx, ny);
    if (tile === T.ICE && !this.player.gear.has(GEAR.CRAMPONS)) {
      this.hurt(2, 'a fall on the ice');
      this.addLog('You slip on the ice! -2 HP.');
      if (this.screen !== 'play') return 'move';
    }
    this.pickup();
    this.readClueIfHere();
    const region = regionAt(nx, ny);
    if (region) {
      this.player.lastRegion = region;
      if (!this.player.regionsVisited.has(region)) {
        this.player.regionsVisited.add(region);
        this.addLog(`Region ${region} — ${REGION_NAMES[region]}.`);
      }
    }
    this.afterPlayerTurn('move');
    this.checkQuestDone();
    this.checkWin();
    return 'move';
  }

  /** Resolve the open wolf choice. key: 'a' attack, 't' toss meat, 'r' retreat. */
  choose(key) {
    if (this.screen !== 'choice' || !this.choice) return 'blocked';
    const { enemy, fromX, fromY } = this.choice;
    if (key === 't' && this.player.meat > 0) {
      this.player.meat -= 1;
      enemy.hp = 0; // the wolf leaves, fed and uninterested
      enemy.left = true;
      this.addLog('You toss dried meat aside. The wolf snatches it and melts into the pines.');
      this.choice = null;
      this.screen = 'play';
      this.afterPlayerTurn('feed');
      return 'feed';
    }
    if (key === 'r') {
      const dx = Math.sign(fromX - enemy.x);
      const dy = Math.sign(fromY - enemy.y);
      const bx = this.player.x + dx;
      const by = this.player.y + dy;
      if (this.walkableForPlayer(bx, by) && !this.enemyAt(bx, by)) {
        this.player.x = bx;
        this.player.y = by;
        this.addLog('You step back slowly, eyes on the wolf. It lets you go — this time.');
      } else {
        this.addLog('No room to step back. The wolf closes in.');
      }
      this.choice = null;
      this.screen = 'play';
      this.afterPlayerTurn('retreat');
      return 'retreat';
    }
    if (key === 'a') {
      this.choice = null;
      this.screen = 'play';
      return this.attack(enemy);
    }
    return 'blocked';
  }

  attack(enemy) {
    const dmg = playerAttack(this.rng, enemy);
    this.addLog(`You hit the ${enemy.name} for ${dmg}.`);
    if (enemy.hp <= 0) {
      this.player.kills += 1;
      this.killsByType[enemy.type] = (this.killsByType[enemy.type] || 0) + 1;
      if (enemy.type === 'goat') {
        this.player.meat += 1;
        this.addLog(`The ${enemy.name} falls. You dress it: +1 dried meat.`);
      } else {
        this.addLog(`The ${enemy.name} falls.`);
      }
      if (enemy.type === 'beast') {
        this.addLog('The Stone Beast is driven out. The summit is quiet.');
      }
    }
    this.afterPlayerTurn('attack');
    this.checkQuestDone();
    return 'attack';
  }

  wait() {
    if (this.screen !== 'play' || this.choice) return 'blocked';
    this.addLog('You catch your breath and listen to the mountain.');
    this.afterPlayerTurn('wait');
    return 'wait';
  }

  eat() {
    if (this.screen !== 'play' || this.choice) return 'blocked';
    if (this.player.rations <= 0) {
      this.addLog('No rations left.');
      return 'blocked';
    }
    this.player.rations -= 1;
    this.heal(4, 'ration');
    this.addLog('You eat a ration. +4 HP.');
    this.afterPlayerTurn('eat');
    return 'eat';
  }

  useHerb() {
    if (this.screen !== 'play' || this.choice) return 'blocked';
    if (this.player.herbs <= 0) {
      this.addLog('No herbs left.');
      return 'blocked';
    }
    this.player.herbs -= 1;
    this.heal(3, 'herb');
    this.addLog('You chew a bitter mountain herb. +3 HP.');
    this.afterPlayerTurn('herb');
    return 'herb';
  }

  heal(n) {
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + n);
  }

  hurt(n, cause) {
    this.player.hp -= n;
    this.deathCause = cause;
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.die();
    }
  }

  die() {
    if (this.screen === 'dead') return;
    this.screen = 'dead';
    this.outcome = {
      result: 'dead',
      cause: this.deathCause || 'the mountain',
      turns: this.turns,
      kills: this.player.kills,
      regions: this.player.regionsVisited.size,
      gear: this.gearList,
      quest: this.quest.name,
      questDone: this.questDone,
    };
    this.addLog(`You die — ${this.outcome.cause}. The mountain keeps your story.`);
  }

  checkWin() {
    if (this.screen !== 'play' || !this.questDone) return;
    const th = this.map.features.trailhead;
    if (this.player.x === th.x && this.player.y === th.y) {
      this.screen = 'won';
      this.outcome = {
        result: 'won',
        turns: this.turns,
        kills: this.player.kills,
        regions: this.player.regionsVisited.size,
        gear: this.gearList,
        quest: this.quest.name,
        hpLeft: this.player.hp,
      };
      this.addLog('You walk out of the pass alive. The mountain lets you go.');
    }
  }

  checkQuestDone() {
    if (this.questDone) return;
    let done = false;
    if (this.questId === 'relic') done = this.hasRelic;
    else if (this.questId === 'curse') {
      const stones = this.map.features.curseStones || [];
      done = stones.length > 0 && stones.every((s) => s.broken);
    } else if (this.questId === 'beast') {
      // The dead beast is filtered out of the enemy list at the end of the
      // turn, so count the kill, not the corpse.
      done = (this.killsByType.beast || 0) > 0;
    }
    if (done) {
      this.questDone = true;
      this.questDoneTurn = this.turns;
      this.addLog(`Quest complete: ${this.quest.name}. Now walk back to the trailhead (region 7).`);
      this.applyReturnChange();
    }
  }

  // ---- the changed pass ----

  applyReturnChange() {
    if (this.returnChanged) return;
    this.returnChanged = true;
    this.storm = true;
    // An avalanche buries the pass between the quarry and the trailhead.
    const pass47 = this.passTiles(4, 7);
    for (const { x, y } of pass47) this.rubble.add(`${x},${y}`);
    // A new gap opens through the quarry wall (region 4 -> 5, second pass).
    const gap = this.carveNewPass(4, 5);
    for (const { x, y } of gap) this.newPass.add(`${x},${y}`);
    // Snow wraiths rise in the storm, away from the player.
    for (let i = 0; i < 3; i += 1) {
      const spot = this.randomFloorFarFromPlayer();
      if (spot) this.map.enemies.push({ x: spot.x, y: spot.y, type: 'wraith', hp: 8, name: 'snow wraith' });
    }
    this.addLog(RETURN_CHANGE.banner);
    for (const line of RETURN_CHANGE.lines) this.addLog(line);
  }

  /** The two door tiles of the pass between two vertically adjacent regions. */
  passTiles(a, b) {
    // Only used for the 4<->7 vertical pass: two tiles in the gap band.
    const oa = { x: ((a - 1) % 3) * (18 + 2), y: Math.floor((a - 1) / 3) * (12 + 2) };
    const x = oa.x + 9;
    const y0 = oa.y + 12;
    return [{ x, y: y0 }, { x, y: y0 + 1 }];
  }

  /** Carve a second pass between regions 4 and 5, one row above the old one. */
  carveNewPass(a, b) {
    const oa = { x: ((a - 1) % 3) * (18 + 2), y: Math.floor((a - 1) / 3) * (12 + 2) };
    const y = oa.y + 3; // a higher gap than the middle pass
    const x0 = oa.x + 18;
    // Open the border tiles on both sides too, or the new pass is sealed.
    this.map.tiles[y][x0 - 1] = T.DOOR;
    this.map.tiles[y][x0] = T.DOOR;
    this.map.tiles[y][x0 + 1] = T.DOOR;
    this.map.tiles[y][x0 + 2] = T.DOOR;
    return [{ x: x0 - 1, y }, { x: x0, y }, { x: x0 + 1, y }, { x: x0 + 2, y }];
  }

  randomFloorFarFromPlayer() {
    for (let tries = 0; tries < 40; tries += 1) {
      const x = int(this.rng, 1, this.map.w - 2);
      const y = int(this.rng, 1, this.map.h - 2);
      const t = this.tileAt(x, y);
      if (t !== T.FLOOR && t !== T.SNOW && t !== T.SCREE) continue;
      if (this.enemyAt(x, y) || this.itemAt(x, y)) continue;
      if (dist(x, y, this.player.x, this.player.y) < 10) continue;
      return { x, y };
    }
    return null;
  }

  spawnWraithNear(x, y) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (this.walkableForEnemy(nx, ny) && !this.enemyAt(nx, ny) && !(nx === this.player.x && ny === this.player.y)) {
        this.map.enemies.push({ x: nx, y: ny, type: 'wraith', hp: 8, name: 'snow wraith' });
        this.addLog('A snow wraith rises from the shattered stone!');
        return;
      }
    }
  }

  // ---- pickups, clues, turns ----

  pickup() {
    const item = this.itemAt(this.player.x, this.player.y);
    if (!item) return;
    item.taken = true;
    if (item.kind === GEAR.MEAT) {
      this.player.meat += 1;
      this.addLog('Picked up dried meat. Wolves will take it instead of a fight.');
    } else if (item.kind === GEAR.RATION) {
      this.player.rations += 1;
      this.addLog('Picked up a ration. Press E to eat (+4 HP).');
    } else if (item.kind === GEAR.HERB) {
      this.player.herbs += 1;
      this.addLog('Picked up a mountain herb. Press H to use it (+3 HP).');
    } else {
      this.player.gear.add(item.kind);
      this.gearFound.push(item.kind);
      const note = {
        [GEAR.ROPE]: 'Picked up a rope. You can cross the chasm now.',
        [GEAR.CRAMPONS]: 'Picked up crampons. Ice will not throw you down now.',
        [GEAR.LANTERN]: 'Picked up a lantern. The dark shrine can be searched now.',
        [GEAR.CLOAK]: 'Picked up a warm cloak. The blizzard cannot bite you now.',
      }[item.kind] || `Picked up ${item.kind}.`;
      this.addLog(note);
    }
  }

  readClueIfHere() {
    const clue = this.map.features.clue;
    if (!clue || this.clueFound) return;
    if (dist(this.player.x, this.player.y, clue.x, clue.y) <= 1) {
      this.clueFound = true;
      this.addLog('You read the tablet at the mountain\'s heart:');
      this.addLog(clueText(this.questId));
    }
  }

  afterPlayerTurn(action) {
    this.turns += 1;
    // The blizzard bites each turn you stand in region 6 without a cloak.
    if (this.screen === 'play' && regionAt(this.player.x, this.player.y) === 6
      && !this.player.gear.has(GEAR.CLOAK)) {
      this.player.hp -= 1;
      this.deathCause = 'the blizzard';
      this.addLog('The blizzard bites. -1 HP.');
      if (this.player.hp <= 0) {
        this.player.hp = 0;
        this.die();
        return;
      }
    }
    this.enemyTurns();
    if (this.screen === 'play') this.checkWin();
  }

  enemyTurns() {
    if (this.screen !== 'play') return;
    for (const enemy of [...this.map.enemies]) {
      if (enemy.hp <= 0 || enemy.left) continue;
      const def = ENEMIES[enemy.type];
      if (this.turns % def.speed !== 0) continue;
      const d = dist(enemy.x, enemy.y, this.player.x, this.player.y);
      if (HOSTILE.has(enemy.type) && d <= 1) {
        const dmg = enemyAttack(this.rng, enemy);
        this.addLog(`The ${enemy.name} hits you for ${dmg}.`);
        this.hurt(dmg, `the ${enemy.name}`);
        if (this.screen !== 'play') return;
        continue;
      }
      if (d <= 6 && HOSTILE.has(enemy.type)) {
        const step = stepToward(enemy.x, enemy.y, this.player.x, this.player.y, (x, y) => {
          if (x === this.player.x && y === this.player.y) return false;
          if (this.enemyAt(x, y)) return false;
          return this.walkableForEnemy(x, y);
        });
        if (step) {
          enemy.x = step.x;
          enemy.y = step.y;
        }
      } else if (enemy.type === 'goat') {
        // Goats drift, never hunt.
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
        const [dx, dy] = dirs[int(this.rng, 0, dirs.length - 1)];
        const nx = enemy.x + dx;
        const ny = enemy.y + dy;
        if (this.walkableForEnemy(nx, ny) && !this.enemyAt(nx, ny)
          && !(nx === this.player.x && ny === this.player.y)) {
          enemy.x = nx;
          enemy.y = ny;
        }
      }
    }
    // Remove the dead and the fed from the board.
    this.map.enemies = this.map.enemies.filter((e) => e.hp > 0 && !e.left);
  }

  // ---- self-checks (used by ?selftest=1) ----

  selfTest() {
    const problems = [];
    const th = this.map.features.trailhead;
    const seen = reachable(this.map, th.x, th.y);
    const mustReach = [];
    for (const item of this.map.items) mustReach.push([`item ${item.kind}`, item.x, item.y]);
    mustReach.push(['clue', this.map.features.clue.x, this.map.features.clue.y]);
    mustReach.push(['shrine', this.map.features.shrine.x, this.map.features.shrine.y]);
    if (this.map.features.relic) mustReach.push(['relic', this.map.features.relic.x, this.map.features.relic.y]);
    for (const s of this.map.features.curseStones || []) mustReach.push(['curse-stone', s.x, s.y]);
    for (const [name, x, y] of mustReach) {
      if (!seen.has(`${x},${y}`)) problems.push(`${name} at ${x},${y} is unreachable from the trailhead`);
    }
    if (this.map.enemies.length < 5) problems.push('too few enemies placed');
    if (this.map.items.length < 8) problems.push('too few items placed');
    return { ok: problems.length === 0, problems, seed: this.seedText, quest: this.questId };
  }
}
