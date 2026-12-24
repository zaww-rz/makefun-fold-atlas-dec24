// Delivery quests chained through the 4,608-route catalog: pick a parcel up
// at one landmark, carry it to a landmark in another district, repeat.
// Folding the destination district beside you is the fast route; walking or
// driving the long way always works too.
import { makeRng, routesFrom } from './world-data.js';

export const DELIVERIES_TO_WIN = 8;

export function createQuestState(seed = 777) {
  return {
    rng: makeRng(seed), phase: 'pickup', // pickup -> deliver -> pickup ...
    fromId: -1, toId: -1, carrying: false,
    delivered: 0, score: 0, elapsed: 0, won: false, lastReward: 0,
  };
}

export function nextQuest(quest, world, nearLandmarkId) {
  const options = routesFrom(world, nearLandmarkId);
  const route = options[Math.floor(quest.rng() * options.length)];
  quest.fromId = route.from; quest.toId = route.to;
  quest.phase = 'pickup'; quest.carrying = false;
  return route;
}

export function questTarget(quest, world) {
  const id = quest.phase === 'pickup' ? quest.fromId : quest.toId;
  return world.landmarks[id];
}

// Called when the player reaches the current target landmark.
// Returns 'picked' | 'delivered' | 'won' | null.
export function arriveAtTarget(quest, world) {
  if (quest.phase === 'pickup') {
    quest.phase = 'deliver'; quest.carrying = true;
    return 'picked';
  }
  if (quest.phase === 'deliver') {
    const from = world.landmarks[quest.fromId];
    const to = world.landmarks[quest.toId];
    const span = Math.hypot(to.x - from.x, to.y - from.y);
    quest.lastReward = 100 + Math.round(span / 12);
    quest.score += quest.lastReward;
    quest.delivered += 1;
    quest.carrying = false;
    if (quest.delivered >= DELIVERIES_TO_WIN) {
      quest.won = true; quest.phase = 'done';
      quest.score += Math.max(0, 600 - Math.floor(quest.elapsed) * 2);
      return 'won';
    }
    nextQuest(quest, world, quest.toId);
    return 'delivered';
  }
  return null;
}

export function questLabel(quest, world) {
  if (quest.phase === 'done') return `Atlas complete — ${quest.delivered} deliveries`;
  const from = world.landmarks[quest.fromId];
  const to = world.landmarks[quest.toId];
  if (quest.phase === 'pickup') return `Pick up the parcel at ${from.name}`;
  return `Deliver to ${to.name} (${world.districts[to.district].name})`;
}
