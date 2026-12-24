// FOLD ATLAS — fold distant districts beside you.
// 12 districts, 288 landmarks, 4,608 delivery routes. Walk or drive the
// paper atlas; press F to fold the target district next to yours and cross
// the crease. Fixed-timestep simulation, read-only state hook for QA.
import { buildWorld, districtAt, makeRng, DISTRICT_SIZE, WORLD_W, WORLD_H } from './world-data.js';
import { createFoldState, startFold, unfold, stepFold, effectivePos, districtUnder, rechargeFold } from './fold-mechanics.js';
import { createQuestState, nextQuest, questTarget, arriveAtTarget } from './quest-system.js';
import { drawWorld, VIEW_W, VIEW_H } from './render-world.js';
import { drawHud, drawBigMap } from './render-hud-map.js';
import { createAudio } from './audio-synth.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261224;
const shot = params.get('shot') || '';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const audio = createAudio();

const VEHICLE_NAMES = ['Paper Dart', 'Atlas Cab', 'Crease Runner', 'Parcel Van', 'Foldmobile', 'Page Turner'];
const VEHICLE_COLORS = ['#d94f4f', '#2e7fd9', '#f2a03c', '#3fae6a', '#8a4fd9', '#e8e3d5'];
const COATS = ['#2e7fd9', '#3fae6a', '#f2a03c', '#8a4fd9', '#d94f8e', '#2ea8a8', '#e8e3d5', '#546e7a'];

function createGame() {
  const world = buildWorld(seed);
  const rng = makeRng(seed ^ 0x51ab);
  const startLandmark = world.landmarks[5 * 24 + 7]; // Clockwork Heights
  const game = {
    world, shot, time: 0, dayT: 0.3, dayLabel: '☀ Morning',
    fold: createFoldState(),
    quest: createQuestState(seed ^ 0x77),
    player: { x: startLandmark.x + 90, y: startLandmark.y + 120, vx: 0, vy: 0, speed: 0, phase: 0, moving: false, dirX: 1 },
    playerVehicle: null, playerDistrict: 5,
    cam: { x: startLandmark.x, y: startLandmark.y, zoom: 0.95 },
    keys: new Set(), mapOpen: false, toast: '', toastUntil: 0,
    questTargetPos: null, rechargeTimer: 0, stepTimer: 0,
    vehicles: [], traffic: [], npcs: [],
  };
  for (const dist of world.districts) {
    for (let i = 0; i < 3; i++) {
      const avenue = Math.floor(rng() * 5);
      game.vehicles.push({
        district: dist.index,
        x: dist.x + avenue * (DISTRICT_SIZE / 4) + 42,
        y: dist.y + 120 + rng() * (DISTRICT_SIZE - 240),
        angle: rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2,
        color: VEHICLE_COLORS[Math.floor(rng() * VEHICLE_COLORS.length)],
        name: VEHICLE_NAMES[Math.floor(rng() * VEHICLE_NAMES.length)],
        fuel: 55 + rng() * 45,
      });
    }
    for (let i = 0; i < 3; i++) {
      const horizontal = rng() > 0.5;
      const lane = Math.floor(rng() * 5) * (DISTRICT_SIZE / 4);
      game.traffic.push({
        district: dist.index, horizontal,
        x: dist.x + (horizontal ? rng() * DISTRICT_SIZE : lane + (rng() > 0.5 ? 14 : -14)),
        y: dist.y + (horizontal ? lane + (rng() > 0.5 ? 14 : -14) : rng() * DISTRICT_SIZE),
        dir: rng() > 0.5 ? 1 : -1, speed: 120 + rng() * 110,
        angle: 0, color: VEHICLE_COLORS[Math.floor(rng() * VEHICLE_COLORS.length)],
      });
    }
    for (let i = 0; i < 6; i++) {
      game.npcs.push({
        district: dist.index,
        x: dist.x + 60 + rng() * (DISTRICT_SIZE - 120),
        y: dist.y + 60 + rng() * (DISTRICT_SIZE - 120),
        angle: rng() * Math.PI * 2, speed: 34 + rng() * 40, phase: rng() * 9,
        coat: COATS[Math.floor(rng() * COATS.length)],
        pants: COATS[Math.floor(rng() * COATS.length)],
        scarf: COATS[Math.floor(rng() * COATS.length)],
        skin: ['#f2c49b', '#c98a5e', '#8a5a3c', '#f7d7b5'][Math.floor(rng() * 4)],
        hair: ['#3a2a1c', '#14100c', '#7a5230', '#c9c9c9', '#d94f4f'][Math.floor(rng() * 5)],
      });
    }
  }
  nextQuest(game.quest, world, startLandmark.id);
  refreshTarget(game);
  return game;
}

function refreshTarget(game) {
  const lm = questTarget(game.quest, game.world);
  const p = effectivePos(game.fold, lm.district, lm.x, lm.y);
  game.questTargetPos = { x: p.x, y: p.y, district: lm.district, id: lm.id, name: lm.name };
}

function toast(game, text, seconds = 3.2) {
  game.toast = text; game.toastUntil = game.time + seconds;
}

function toggleFold(game) {
  const fold = game.fold;
  if (fold.animating) return;
  if (fold.foldedDistrict >= 0) {
    // Standing on the folded page? You ride it home as it unfolds.
    if (game.playerDistrict === fold.foldedDistrict) {
      game.player.x -= fold.offsetX; game.player.y -= fold.offsetY;
      if (game.playerVehicle) { game.playerVehicle.x = game.player.x; game.playerVehicle.y = game.player.y; }
    }
    if (unfold(fold)) { audio.unfold(); toast(game, 'Unfolded — the atlas is flat again'); }
    refreshTarget(game);
    return;
  }
  const targetDistrict = game.questTargetPos.district;
  if (targetDistrict === game.playerDistrict) {
    toast(game, 'Your target is already in this district — walk the gold route!');
    audio.denied(); return;
  }
  if (fold.charges <= 0) {
    toast(game, 'No fold charges — recharge at any landmark ★');
    audio.denied(); return;
  }
  const focusLm = questTarget(game.quest, game.world);
  if (startFold(fold, targetDistrict, game.playerDistrict, focusLm, game.player)) {
    audio.fold();
    toast(game, `FOLDING ${game.world.districts[targetDistrict].name} beside you…`, 3.6);
  }
  refreshTarget(game);
}

function toggleVehicle(game) {
  if (game.playerVehicle) {
    const v = game.playerVehicle;
    v.x = game.player.x; v.y = game.player.y; v.district = game.playerDistrict;
    game.playerVehicle = null;
    game.player.x += 56; audio.engine(0);
    toast(game, `Parked the ${v.name} — on foot again`);
    return;
  }
  let best = null, bestD = 110;
  for (const v of game.vehicles) {
    const p = effectivePos(game.fold, v.district, v.x, v.y);
    const d = Math.hypot(p.x - game.player.x, p.y - game.player.y);
    if (d < bestD) { bestD = d; best = { v, p }; }
  }
  if (best) {
    game.playerVehicle = best.v;
    game.player.x = best.p.x; game.player.y = best.p.y;
    toast(game, `Driving the ${best.v.name} — E to get out, F still folds!`);
    audio.pickup();
  } else {
    toast(game, 'No vehicle nearby — look for a parked car on an avenue');
    audio.denied();
  }
}

function stepGame(game, dt) {
  game.time += dt;
  if (!game.quest.won) game.quest.elapsed += dt;
  game.dayT = (0.3 + game.time / 420) % 1;
  game.dayLabel = game.dayT < 0.12 ? '🌅 Dawn' : game.dayT < 0.55 ? '☀ Daytime' : game.dayT < 0.78 ? '🌇 Golden hour' : '🌙 Night';
  stepFold(game.fold, dt);
  refreshTarget(game);

  const k = game.keys;
  let ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
  let iy = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
  const len = Math.hypot(ix, iy) || 1; ix /= len; iy /= len;
  const driving = !!game.playerVehicle;
  const maxSpeed = driving
    ? (game.playerVehicle.fuel > 0 ? 575 : 130)
    : (k.has('shift') ? 335 : 238);
  const accel = driving ? 2.6 : 7.5;
  game.player.vx += (ix * maxSpeed - game.player.vx) * Math.min(1, accel * dt);
  game.player.vy += (iy * maxSpeed - game.player.vy) * Math.min(1, accel * dt);
  if (!ix && !iy) {
    const damp = Math.exp(-(driving ? 1.1 : 6) * dt);
    game.player.vx *= damp; game.player.vy *= damp;
  }
  game.player.x += game.player.vx * dt;
  game.player.y += game.player.vy * dt;
  game.player.x = Math.max(24, Math.min(WORLD_W - 24, game.player.x));
  game.player.y = Math.max(24, Math.min(WORLD_H - 24, game.player.y));
  game.player.speed = Math.hypot(game.player.vx, game.player.vy);
  game.player.moving = game.player.speed > 24;
  if (game.player.moving) {
    game.player.phase += dt * (driving ? 2 : game.player.speed / 26);
    if (Math.abs(game.player.vx) > 12) game.player.dirX = Math.sign(game.player.vx);
    if (!driving) {
      game.stepTimer -= dt;
      if (game.stepTimer <= 0) { audio.step(); game.stepTimer = 0.34; }
    }
  }
  if (driving) {
    const v = game.playerVehicle;
    if (game.player.speed > 30) v.angle = Math.atan2(game.player.vy, game.player.vx);
    v.x = game.player.x; v.y = game.player.y;
    v.fuel = Math.max(0, v.fuel - game.player.speed * dt * 0.006);
    audio.engine(Math.min(1, game.player.speed / 575));
  }
  game.playerDistrict = districtUnder(game.fold, game.player.x, game.player.y, districtAt);

  // Building collision (soft push-out) for the district under the player.
  for (const b of game.world.buildings) {
    if (b.district !== game.playerDistrict && b.district !== game.fold.foldedDistrict) continue;
    const p = effectivePos(game.fold, b.district, b.x, b.y);
    const nx = Math.max(p.x, Math.min(p.x + b.w, game.player.x));
    const ny = Math.max(p.y, Math.min(p.y + b.h, game.player.y));
    const dx = game.player.x - nx, dy = game.player.y - ny;
    const d2 = dx * dx + dy * dy, r = driving ? 34 : 18;
    if (d2 < r * r && d2 > 0.01) {
      const d = Math.sqrt(d2);
      game.player.x = nx + dx / d * r; game.player.y = ny + dy / d * r;
    }
  }

  // Traffic + pedestrians wander their home district.
  for (const car of game.traffic) {
    const dist = game.world.districts[car.district];
    if (car.horizontal) {
      car.x += car.dir * car.speed * dt;
      car.angle = car.dir > 0 ? 0 : Math.PI;
      if (car.x < dist.x - 60) car.x = dist.x + DISTRICT_SIZE + 60;
      if (car.x > dist.x + DISTRICT_SIZE + 60) car.x = dist.x - 60;
    } else {
      car.y += car.dir * car.speed * dt;
      car.angle = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (car.y < dist.y - 60) car.y = dist.y + DISTRICT_SIZE + 60;
      if (car.y > dist.y + DISTRICT_SIZE + 60) car.y = dist.y - 60;
    }
  }
  for (const npc of game.npcs) {
    npc.phase += dt * 6;
    npc.x += Math.cos(npc.angle) * npc.speed * dt;
    npc.y += Math.sin(npc.angle) * npc.speed * dt;
    const dist = game.world.districts[npc.district];
    if (npc.x < dist.x + 30 || npc.x > dist.x + DISTRICT_SIZE - 30 ||
        npc.y < dist.y + 30 || npc.y > dist.y + DISTRICT_SIZE - 30) {
      npc.angle += Math.PI * (0.8 + Math.random() * 0.4);
      npc.x = Math.max(dist.x + 32, Math.min(dist.x + DISTRICT_SIZE - 32, npc.x));
      npc.y = Math.max(dist.y + 32, Math.min(dist.y + DISTRICT_SIZE - 32, npc.y));
    }
  }

  // Landmark services: fold recharge + fuel, and quest arrival.
  let nearLandmark = null, nearD = 1e9;
  for (const lm of game.world.landmarks) {
    const p = effectivePos(game.fold, lm.district, lm.x, lm.y);
    const d = Math.hypot(p.x - game.player.x, p.y - game.player.y);
    if (d < nearD) { nearD = d; nearLandmark = lm; }
  }
  if (nearD < 86) {
    game.rechargeTimer += dt;
    if (game.rechargeTimer > 3.5) {
      game.rechargeTimer = 0;
      if (rechargeFold(game.fold) > 0) toast(game, `✦ Fold charge restored at ${nearLandmark.name}`);
      if (driving && game.playerVehicle.fuel < 100) {
        game.playerVehicle.fuel = 100;
        toast(game, `⛽ Fuel refilled at ${nearLandmark.name}`);
      }
    }
  } else game.rechargeTimer = 0;

  const target = game.questTargetPos;
  if (target && game.quest.phase !== 'done' &&
      Math.hypot(target.x - game.player.x, target.y - game.player.y) < 66) {
    const result = arriveAtTarget(game.quest, game.world);
    if (result === 'picked') { audio.pickup(); toast(game, `📦 Parcel picked up! Deliver to ${game.world.landmarks[game.quest.toId].name} — F folds it beside you`, 4.5); }
    if (result === 'delivered') { audio.deliver(); toast(game, `✅ Delivered! +${game.quest.lastReward} · next parcel at ${game.world.landmarks[game.quest.fromId].name}`, 4.5); }
    if (result === 'won') { audio.deliver(); toast(game, '🏆 Atlas complete!', 6); }
    refreshTarget(game);
  }

  // Camera: lead the player, widen at driving speed.
  const targetZoom = driving ? 0.8 : 0.95;
  game.cam.zoom += (targetZoom - game.cam.zoom) * Math.min(1, dt * 2.2);
  const leadX = game.player.x + game.player.vx * 0.32;
  const leadY = game.player.y + game.player.vy * 0.32;
  game.cam.x += (leadX - game.cam.x) * Math.min(1, dt * 4.5);
  game.cam.y += (leadY - game.cam.y) * Math.min(1, dt * 4.5);
}

// Screenshot staging (?shot=cover|map|quest|drive): real game state, posed.
function stageShot(game) {
  game.time = 3.2; game.dayT = 0.32; game.dayLabel = '☀ Morning';
  const lmIn = (district, pick) => {
    const list = game.world.landmarks.filter(l => l.district === district);
    return list.reduce((a, b) => (pick(b) < pick(a) ? b : a));
  };
  if (shot === 'cover' || shot === 'map') {
    // Anchor Clockwork Heights (5), fold Starfall Observatory (11) beside it.
    const target = lmIn(11, l => (l.x - game.world.districts[11].x) + Math.abs((l.y - game.world.districts[11].y) - 620) * 0.6);
    game.quest.fromId = game.world.landmarks[5 * 24 + 7].id;
    game.quest.toId = target.id;
    game.quest.phase = 'deliver'; game.quest.carrying = true;
    game.quest.delivered = 3; game.quest.score = 1240; game.quest.elapsed = 187;
    game.playerDistrict = 5;
    const creaseX = game.world.districts[5].x + DISTRICT_SIZE;
    game.player.x = creaseX - 165; game.player.y = game.world.districts[5].y + 470;
    game.player.phase = 1.1; game.player.moving = true; game.player.dirX = 1;
    // A parked Foldmobile right by the hero.
    const v = game.vehicles.find(vv => vv.district === 5);
    v.x = game.player.x - 150; v.y = game.player.y + 105; v.angle = -0.35; v.name = 'Foldmobile'; v.color = '#d94f4f';
    startFold(game.fold, 11, 5, target, game.player);
    if (shot === 'cover') {
      // Freeze mid-fold: page edge-on, crease + shadow + both districts.
      game.fold.anim = 0.66; game.fold.animating = true;
      const ease = 1 - Math.pow(-2 * 0.66 + 2, 2) / 2;
      game.fold.offsetX = game.fold.toX * ease;
      game.fold.offsetY = game.fold.toY * ease;
      game.cam.x = creaseX + 30; game.cam.y = game.player.y + 55; game.cam.zoom = 0.9;
      toast(game, 'FOLDING Starfall beside you…', 99);
    } else {
      game.fold.anim = 1; game.fold.animating = false;
      game.fold.offsetX = game.fold.toX; game.fold.offsetY = game.fold.toY;
      game.mapOpen = true;
      game.cam.x = game.player.x; game.cam.y = game.player.y; game.cam.zoom = 0.9;
    }
  } else if (shot === 'quest') {
    const lm = lmIn(2, l => Math.abs(l.x - (game.world.districts[2].x + 430)) + Math.abs(l.y - (game.world.districts[2].y + 420)));
    game.quest.fromId = lm.id;
    game.quest.toId = game.world.landmarks[9 * 24 + 4].id;
    game.quest.phase = 'pickup'; game.quest.carrying = false;
    game.quest.delivered = 1; game.quest.score = 340; game.quest.elapsed = 74;
    game.playerDistrict = 2;
    game.player.x = lm.x - 120; game.player.y = lm.y + 130;
    game.player.phase = 2.2; game.player.moving = true;
    const v = game.vehicles.find(vv => vv.district === 2);
    v.x = lm.x + 215; v.y = lm.y + 150; v.angle = 0.5; v.name = 'Atlas Cab'; v.color = '#f2a03c';
    game.cam.x = lm.x + 30; game.cam.y = lm.y + 10; game.cam.zoom = 0.98;
    toast(game, `Pick up the parcel at ${lm.name} ★`, 99);
  } else if (shot === 'drive') {
    const target = lmIn(8, l => Math.abs(l.y - (game.world.districts[8].y + 460)));
    game.quest.fromId = game.world.landmarks[5 * 24 + 7].id;
    game.quest.toId = target.id;
    game.quest.phase = 'deliver'; game.quest.carrying = true;
    game.quest.delivered = 5; game.quest.score = 1980; game.quest.elapsed = 264;
    // Fold Lantern Canal (8) beside Clockwork Heights (5), drive the crease.
    game.playerDistrict = 5;
    startFold(game.fold, 8, 5, target, { x: game.world.districts[5].x + DISTRICT_SIZE - 130, y: game.world.districts[5].y + 470 });
    game.fold.anim = 1; game.fold.animating = false;
    game.fold.offsetX = game.fold.toX; game.fold.offsetY = game.fold.toY;
    const v = game.vehicles.find(vv => vv.district === 5);
    v.name = 'Crease Runner'; v.color = '#2e7fd9'; v.fuel = 72; v.angle = -0.12;
    game.playerVehicle = v;
    const creaseX = game.world.districts[5].x + DISTRICT_SIZE;
    game.player.x = creaseX - 130; game.player.y = game.world.districts[5].y + 470;
    game.player.vx = 520; game.player.vy = -40; game.player.speed = 522;
    v.x = game.player.x; v.y = game.player.y;
    game.cam.x = game.player.x + 95; game.cam.y = game.player.y - 10; game.cam.zoom = 0.85;
    toast(game, 'Crossing the crease into Lantern Canal!', 99);
  }
  refreshTarget(game);
  // Scatter a few pedestrians/traffic near the camera for life.
  let i = 0;
  for (const npc of game.npcs) {
    if (i >= 7) break;
    npc.district = game.playerDistrict;
    npc.x = game.cam.x - 420 + i * 135; npc.y = game.cam.y + 190 - (i % 3) * 150;
    npc.phase = i * 1.3; i++;
  }
}

let game = createGame();
if (shot) stageShot(game);

addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  audio.unlock();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  if (e.repeat) return;
  game.keys.add(key);
  if (key === 'f') toggleFold(game);
  if (key === 'e') toggleVehicle(game);
  if (key === 'm' || key === 'escape') game.mapOpen = !game.mapOpen;
  if (key === 'n') toast(game, audio.toggleMute() ? '🔇 Sound off' : '🔊 Sound on');
  if (key === 'r' && game.quest.won) { game = createGame(); }
});
addEventListener('keyup', (e) => game.keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => audio.unlock());

function publishState() {
  const target = game.questTargetPos;
  window.__gameState = Object.freeze({
    title: 'FOLD ATLAS', shot,
    playerX: Math.round(game.player.x), playerY: Math.round(game.player.y),
    playerDistrict: game.playerDistrict,
    districtName: game.world.districts[game.playerDistrict].name,
    speed: Math.round(game.player.speed),
    driving: !!game.playerVehicle,
    foldedDistrict: game.fold.foldedDistrict,
    foldCharges: game.fold.charges, foldsUsed: game.fold.foldsUsed,
    questPhase: game.quest.phase, carrying: game.quest.carrying,
    delivered: game.quest.delivered, score: game.quest.score, won: game.quest.won,
    targetName: target ? target.name : null,
    targetX: target ? Math.round(target.x) : null,
    targetY: target ? Math.round(target.y) : null,
    targetDistance: target ? Math.round(Math.hypot(target.x - game.player.x, target.y - game.player.y)) : null,
    nearestVehicle: (() => {
      let best = null, bestD = 1e9;
      for (const v of game.vehicles) {
        const p = effectivePos(game.fold, v.district, v.x, v.y);
        const d = Math.hypot(p.x - game.player.x, p.y - game.player.y);
        if (d < bestD) { bestD = d; best = { x: Math.round(p.x), y: Math.round(p.y), distance: Math.round(d), name: v.name }; }
      }
      return best;
    })(),
    districts: game.world.districts.length,
    landmarks: game.world.landmarks.length,
    routes: game.world.routes.length,
    mapOpen: game.mapOpen,
  });
}

const STEP = 1 / 60;
let accumulator = 0, last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!shot) {
    accumulator += dt;
    while (accumulator >= STEP) { stepGame(game, STEP); accumulator -= STEP; }
  }
  drawWorld(ctx, game);
  drawHud(ctx, game);
  if (game.mapOpen) drawBigMap(ctx, game);
  publishState();
}
requestAnimationFrame(frame);
publishState();
