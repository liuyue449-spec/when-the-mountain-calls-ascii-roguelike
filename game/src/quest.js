// When the Mountain Calls — the quest.
// One seed sets exactly one quest. The clue tablet at the mountain's heart
// always tells the truth about that quest: where the goal waits and what
// gear the way there demands. Rumours lie; the tablet does not.
import { QUESTS } from './config.js';

const QUEST_IDS = ['relic', 'curse', 'beast'];

/** Quest id for a seed number: relic, curse or beast, in turn. */
export function questForSeed(seedNumber) {
  return QUEST_IDS[((seedNumber % 3) + 3) % 3];
}

export function questDef(questId) {
  return QUESTS[questId];
}

/** The true clue, written for this seed's quest. Shown in the panel once read. */
export function clueText(questId) {
  if (questId === 'relic') {
    return 'CLUE (true): the Sunken Relic sleeps in the Summit Shrine, past the chasm — bring a rope, and a lantern to see it in the dark.';
  }
  if (questId === 'curse') {
    return 'CLUE (true): three curse-stones bind the pass — in the Meadow, the Blizzard Field and the Scree Slope. Shatter all three.';
  }
  return 'CLUE (true): the Stone Beast dens at the Summit Shrine, past the chasm — bring a rope, and do not face it hurt.';
}

/** The false rumour a traveller may hear at the trailhead. The tablet corrects it. */
export function rumourText(questId) {
  if (questId === 'relic') return 'RUMOUR: they say the relic is buried in the Frozen Tarn. (The tablet says otherwise.)';
  if (questId === 'curse') return 'RUMOUR: they say one stone is enough. (The tablet says otherwise.)';
  return 'RUMOUR: they say the Beast fears fire and flees from torches. (The tablet says otherwise.)';
}

/** What the return journey does to the pass, once the quest is done. */
export const RETURN_CHANGE = {
  banner: 'THE MOUNTAIN WAKES — the pass has changed!',
  lines: [
    'An avalanche buries the old way down.',
    'A new gap opens through the quarry wall.',
    'Snow wraiths rise in the storm.',
    'Find another way to the trailhead.',
  ],
};
