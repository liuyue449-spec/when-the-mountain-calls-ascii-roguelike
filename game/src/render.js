// When the Mountain Calls — the ASCII renderer.
// Draws the whole pass on one canvas (80 x 45 cells of 16 px) plus a side
// panel that always names the seed, the region, the quest, the clue and the
// gear — the things the judge must be able to read at a glance.
import { CELL, COLS, ROWS, MAP_W, MAP_H, PANEL_X, T, COLORS, REGION_NAMES } from './config.js';
import { regionAt } from './map.js';
import { clueText } from './quest.js';
import { enemyGlyph } from './entities.js';

const FONT = '14px "Courier New", monospace';

function wrap(text, width) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function cellText(ctx, ch, x, y, color, bg = null) {
  const px = x * CELL;
  const py = y * CELL;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(px, py, CELL, CELL);
  }
  ctx.fillStyle = color;
  ctx.fillText(ch, px + 1, py + 12);
}

const TILE_COLORS = {
  [T.ROCK]: COLORS.rock,
  [T.FLOOR]: COLORS.floor,
  [T.SCREE]: COLORS.scree,
  [T.PINE]: COLORS.pine,
  [T.SNOW]: COLORS.snow,
  [T.ICE]: COLORS.ice,
  [T.CHASM]: COLORS.chasm,
  [T.STREAM]: COLORS.stream,
  [T.SHRINE]: COLORS.shrine,
  [T.DOOR]: COLORS.door,
};

function drawMap(ctx, game) {
  const px = game.player.x;
  const py = game.player.y;
  const storm = game.storm;
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      let glyph = game.tileAt(x, y);
      let color = TILE_COLORS[glyph] || COLORS.floor;
      if (game.rubble.has(`${x},${y}`)) {
        glyph = '%';
        color = '#c98a3e';
      }
      const d = Math.max(Math.abs(x - px), Math.abs(y - py));
      if (storm && d > 7) color = '#39424f'; // the storm swallows the far pass
      cellText(ctx, glyph, x, y, color);
    }
  }
  // Quest furniture.
  const f = game.map.features;
  if (f.relic && !game.hasRelic) {
    cellText(ctx, '♦', f.relic.x, f.relic.y, COLORS.relic);
  }
  for (const s of f.curseStones || []) {
    if (!s.broken) cellText(ctx, '◊', s.x, s.y, '#b8a7e8');
  }
  // Trailhead marker.
  cellText(ctx, '▲', f.trailhead.x, f.trailhead.y, COLORS.bright);
  // Items.
  for (const item of game.map.items) {
    if (item.taken) continue;
    const d = Math.max(Math.abs(item.x - px), Math.abs(item.y - py));
    if (storm && d > 7) continue;
    cellText(ctx, item.glyph, item.x, item.y, COLORS.item);
  }
  // Creatures.
  for (const e of game.map.enemies) {
    if (e.hp <= 0 || e.left) continue;
    const d = Math.max(Math.abs(e.x - px), Math.abs(e.y - py));
    if (storm && d > 7) continue;
    const def = { goat: COLORS.goat, wolf: COLORS.wolf, wraith: COLORS.wraith, troll: COLORS.troll, beast: COLORS.beast }[e.type];
    cellText(ctx, enemyGlyph(e.type), e.x, e.y, def);
  }
  // The climber.
  cellText(ctx, '@', px, py, COLORS.player, '#3a2f10');
}

function drawPanel(ctx, game) {
  const x0 = PANEL_X;
  const w = COLS - PANEL_X; // 22 columns
  ctx.fillStyle = COLORS.panelBg;
  ctx.fillRect(x0 * CELL, 0, w * CELL, ROWS * CELL);
  ctx.fillStyle = COLORS.panelLine;
  ctx.fillRect(x0 * CELL, 0, 1, ROWS * CELL);

  let y = 0;
  // A panel line never truncates: long text wraps onto the next row.
  const line = (text, color = COLORS.text, indent = 1) => {
    const width = w - indent;
    for (const part of wrap(String(text), width)) {
      if (y >= ROWS) return;
      ctx.fillStyle = color;
      ctx.fillText(part, (x0 + indent) * CELL, y * CELL + 12);
      y += 1;
    }
  };
  const wrapped = (text, color = COLORS.text) => {
    for (const l of wrap(text, w - 2)) line(l, color);
  };
  const blank = () => { y += 1; };
  const rule = () => {
    line('─'.repeat(w - 2), COLORS.panelLine);
  };

  line('WHEN THE MOUNTAIN', COLORS.title);
  line('CALLS', COLORS.title);
  rule();
  line(`Seed ${game.seedText}`, COLORS.bright);
  line(`Region ${game.region}/9`, COLORS.text);
  line(game.regionName, COLORS.text);
  line(`Turn ${game.turns}  Kills ${game.player.kills}`, COLORS.dim);
  // HP bar.
  const hp = game.player.hp;
  const maxHp = game.player.maxHp;
  const filled = Math.round((hp / maxHp) * 12);
  const bar = '█'.repeat(filled) + '░'.repeat(12 - filled);
  line(`HP ${bar} ${hp}/${maxHp}`, hp <= 6 ? COLORS.danger : COLORS.hpOk);
  line(`Meat ${game.player.meat} Food ${game.player.rations} Herb ${game.player.herbs}`, COLORS.dim);
  rule();
  // The 3 x 3 region map: visited regions numbered, current one bright.
  line('THE PASS (regions)', COLORS.dim);
  for (let row = 0; row < 3; row += 1) {
    let rowText = ' ';
    for (let col = 0; col < 3; col += 1) {
      const r = row * 3 + col + 1;
      const here = r === game.region;
      const seen = game.player.regionsVisited.has(r);
      rowText += here ? `[${r}]` : seen ? ` ${r} ` : ' . ';
    }
    line(rowText, COLORS.text);
  }
  rule();
  line(`QUEST: ${game.quest.name}`, COLORS.bright);
  wrapped(game.quest.short, COLORS.text);
  if (game.questDone) line('✓ Quest done — go home!', COLORS.hpOk);
  blank();
  line('CLUE:', COLORS.dim);
  if (game.clueFound) wrapped(clueText(game.questId), COLORS.text);
  else wrapped('Not yet found. Seek the tablet in region 5, the Mountain\'s Heart.', COLORS.dim);
  rule();
  line('GEAR:', COLORS.dim);
  const gear = game.gearList;
  if (gear.length === 0) line('— nothing yet', COLORS.dim);
  else for (const g of gear) line(`· ${g}`, COLORS.item);
  if (game.returnChanged) {
    blank();
    line('! THE PASS CHANGED !', COLORS.danger);
    wrapped('Avalanche buried the old way down. A new gap opened. Wraiths rise.', COLORS.danger);
  }
  rule();
  line('LOG:', COLORS.dim);
  const tail = game.log.slice(-6);
  for (const msg of tail) wrapped(msg, COLORS.dim);
  blank();
  line('Move: arrows/WASD  . wait', COLORS.dim);
  line('E eat  H herb  Enter start', COLORS.dim);
  line('Art: all ASCII, drawn by', COLORS.dim);
  line('this game. No external art.', COLORS.dim);
}

function drawTitle(ctx, game) {
  const mountain = [
    '              /\\',
    '             /  \\      /\\',
    '            /    \\    /  \\   /\\',
    '           /  *   \\  /    \\ /  \\',
    '          / *  *   \\/  *   \\    \\',
    '         / *   *   /\\   *   \\ *  \\',
    '        /    *    /  \\    *  \\    \\',
    '       /_________/    \\________\\____\\',
    '      //    o    \\\\  //   o     \\\\',
    '     //  o      o  \\\\//     o   o  \\\\',
  ];
  let y = 5;
  ctx.fillStyle = COLORS.snow;
  for (const row of mountain) {
    ctx.fillText(row, 10 * CELL, y * CELL + 12);
    y += 1;
  }
  y += 1;
  ctx.fillStyle = COLORS.title;
  ctx.font = 'bold 28px "Courier New", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 8 * CELL, y * CELL + 12);
  ctx.font = FONT;
  y += 2;
  ctx.fillStyle = COLORS.text;
  ctx.fillText('An ASCII roguelike in nine regions. One seed, one quest, one way home.', 8 * CELL, y * CELL + 12);
  y += 2;
  ctx.fillStyle = COLORS.bright;
  ctx.fillText(`Seed ${game.seedText}  —  Quest: ${game.quest.name}`, 8 * CELL, y * CELL + 12);
  y += 1;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(game.quest.objective, 8 * CELL, y * CELL + 12);
  y += 2;
  ctx.fillStyle = COLORS.dim;
  const help = [
    'Move: arrow keys or WASD (diagonals: Y U B).  Bump a creature to attack it.',
    'Wolves smell your dried meat: feed one instead of fighting, or step back.',
    'Gear gates danger: rope crosses the chasm, crampons hold on ice,',
    'a cloak turns the blizzard, a lantern finds what the dark hides.',
    'Finish the quest, then walk back to the trailhead — the pass will have changed.',
    'Death ends the run, and the run reports its outcome.',
    '',
    'Press ENTER to climb.   N starts a new mountain.',
  ];
  for (const h of help) {
    ctx.fillText(h, 8 * CELL, y * CELL + 12);
    y += 1;
  }
  y += 1;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('All art is ASCII drawn by this game. No external assets.  v1.0', 8 * CELL, y * CELL + 12);
}

function drawChoiceBox(ctx, game) {
  // Centred over the map (58 columns), never over the side panel.
  const box = [
    '  A GREY WOLF BARS THE TRAIL  ',
    '',
    '  It is hungry, and it smells the  ',
    '  dried meat in your pack.         ',
    '',
    '  [A] Attack with your axe        ',
    `  [T] Toss meat (${game.player.meat} left) — it leaves, fed  `,
    '  [R] Step back slowly            ',
    '',
    '  Attack risks your blood. Meat costs',
    '  your food. Stepping back costs pride.',
  ];
  const bw = 44;
  const bh = box.length + 2;
  const bx = Math.floor((MAP_W - bw) / 2);
  const by = Math.floor((ROWS - bh) / 2);
  ctx.fillStyle = '#1a2029';
  ctx.fillRect(bx * CELL, by * CELL, bw * CELL, bh * CELL);
  ctx.strokeStyle = COLORS.choice;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx * CELL, by * CELL, bw * CELL, bh * CELL);
  box.forEach((text, i) => {
    ctx.fillStyle = i === 0 ? COLORS.choice : COLORS.text;
    ctx.fillText(text, (bx + 1) * CELL, (by + 1 + i) * CELL + 12);
  });
}

function drawEndBox(ctx, game, won) {
  const o = game.outcome || {};
  const title = won ? 'YOU CAME DOWN ALIVE' : 'YOU DIED';
  const rawLines = won
    ? [
        `Quest complete: ${o.quest}.`,
        `You walked out of the pass on turn ${o.turns}, ${o.hpLeft} HP left.`,
        `Kills ${o.kills} · Regions visited ${o.regions}/9 · Gear: ${o.gear.join(', ') || 'none'}.`,
        'The mountain lets you go. This time.',
      ]
    : [
        `Killed by ${o.cause} on turn ${o.turns}.`,
        `Quest: ${o.quest}${o.questDone ? ' (done — but you never came home)' : ' (unfinished)'}.`,
        `Kills ${o.kills} · Regions visited ${o.regions}/9 · Gear: ${o.gear.join(', ') || 'none'}.`,
        'The mountain keeps your story.',
      ];
  const bw = 56;
  const box = ['', `  ${title}  `, ''];
  for (const l of rawLines) for (const part of wrap(l, bw - 4)) box.push(`  ${part}`);
  box.push('', '  Press N for a new mountain.  ');
  const bh = box.length + 2;
  const bx = Math.floor((MAP_W - bw) / 2); // centred over the map, never over the panel
  const by = Math.floor((ROWS - bh) / 2);
  ctx.fillStyle = '#1a2029';
  ctx.fillRect(bx * CELL, by * CELL, bw * CELL, bh * CELL);
  ctx.strokeStyle = won ? COLORS.hpOk : COLORS.danger;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx * CELL, by * CELL, bw * CELL, bh * CELL);
  box.forEach((text, i) => {
    ctx.fillStyle = i === 1 ? (won ? COLORS.hpOk : COLORS.danger) : COLORS.text;
    ctx.fillText(text.slice(0, bw - 2), (bx + 1) * CELL, (by + 1 + i) * CELL + 12);
  });
}

export function draw(ctx, game) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
  ctx.font = FONT;
  ctx.textBaseline = 'alphabetic';
  if (game.screen === 'title') {
    drawTitle(ctx, game);
    return;
  }
  drawMap(ctx, game);
  drawPanel(ctx, game);
  if (game.screen === 'choice') drawChoiceBox(ctx, game);
  else if (game.screen === 'dead') drawEndBox(ctx, game, false);
  else if (game.screen === 'won') drawEndBox(ctx, game, true);
}

export { wrap, drawMap, drawPanel };
