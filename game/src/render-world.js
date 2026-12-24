// World renderer: layered paper-atlas districts, pseudo-3D buildings,
// landmark icons with name pills, roads, traffic, people, the glowing
// delivery route and the visible paper crease where a district is folded.
import { DISTRICT_SIZE, districtOrigin } from './world-data.js';
import { effectivePos, foldSqueeze } from './fold-mechanics.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function makeProjector(game) {
  const zoom = game.cam.zoom;
  return {
    zoom,
    x(wx) { return (wx - game.cam.x) * zoom + VIEW_W / 2; },
    y(wy) { return (wy - game.cam.y) * zoom + VIEW_H / 2; },
    visible(wx, wy, pad = 160) {
      const sx = this.x(wx), sy = this.y(wy);
      return sx > -pad && sx < VIEW_W + pad && sy > -pad && sy < VIEW_H + pad;
    },
  };
}

// The crease is the shared edge between the anchor district and the tile
// the folded district lands on (its west edge when landing east of anchor).
export function creaseWorldX(game) {
  const fold = game.fold;
  const o = districtOrigin(fold.foldedDistrict);
  const anchor = districtOrigin(fold.anchorDistrict);
  const landingX = o.x + fold.offsetX;
  return landingX >= anchor.x ? landingX : landingX + DISTRICT_SIZE;
}

// Position of an entity, with the paper squeeze applied mid-fold.
function entityPos(game, district, x, y) {
  const p = effectivePos(game.fold, district, x, y);
  if (district === game.fold.foldedDistrict && game.fold.animating) {
    const creaseX = creaseWorldX(game);
    const squeeze = foldSqueeze(game.fold);
    p.x = creaseX + (p.x - creaseX) * squeeze;
  }
  return p;
}

function drawDistrictGround(ctx, game, P, dist, originX, originY, ghost) {
  const sx = P.x(originX);
  const sy = P.y(originY);
  const s = DISTRICT_SIZE * P.zoom;
  if (sx + s < -80 || sx > VIEW_W + 80 || sy + s < -80 || sy > VIEW_H + 80) return;
  ctx.save();
  // Mid-fold the page itself squeezes toward the crease, edge-on.
  if (!ghost && dist.index === game.fold.foldedDistrict && game.fold.animating) {
    const creaseSx = P.x(creaseWorldX(game));
    ctx.translate(creaseSx, 0);
    ctx.scale(foldSqueeze(game.fold), 1);
    ctx.translate(-creaseSx, 0);
  }
  if (ghost) {
    ctx.fillStyle = 'rgba(240,236,220,0.85)';
    ctx.fillRect(sx, sy, s, s);
    ctx.strokeStyle = 'rgba(90,80,60,0.55)'; ctx.lineWidth = 3; ctx.setLineDash([16, 12]);
    ctx.strokeRect(sx + 8, sy + 8, s - 16, s - 16); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(70,60,45,0.85)';
    ctx.font = 'bold 34px Verdana'; ctx.textAlign = 'center';
    ctx.fillText(dist.name.toUpperCase(), sx + s / 2, sy + s / 2 - 14);
    ctx.font = 'bold 24px Verdana';
    ctx.fillText('— folded beside you →', sx + s / 2, sy + s / 2 + 28);
    ctx.restore(); return;
  }
  const grad = ctx.createLinearGradient(sx, sy, sx + s, sy + s);
  grad.addColorStop(0, shade(dist.ground, 26)); grad.addColorStop(1, shade(dist.ground, -30));
  ctx.fillStyle = grad; ctx.fillRect(sx, sy, s, s);
  // Biome texture: seeded speckles / rows / sparkles.
  for (let i = 0; i < 130; i++) {
    const px = sx + hash(dist.index * 1000 + i * 3) * s;
    const py = sy + hash(dist.index * 2000 + i * 7) * s;
    ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.10)';
    if (dist.biome === 'garden' || dist.biome === 'orchard' || dist.biome === 'forest') {
      ctx.fillRect(px, py, 26 * P.zoom, 5 * P.zoom);
    } else if (dist.biome === 'neon' || dist.biome === 'astral') {
      ctx.beginPath(); ctx.arc(px, py, 3.2, 0, 7); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(px, py, 12 * P.zoom, 5 * P.zoom, hash(i) * 3, 0, 7); ctx.fill();
    }
  }
  // Water band for harbor / canal / coral districts.
  if (dist.biome === 'harbor' || dist.biome === 'canal' || dist.biome === 'coral') {
    const wy = sy + s * 0.82;
    const wg = ctx.createLinearGradient(0, wy, 0, sy + s);
    wg.addColorStop(0, '#3fa8c9'); wg.addColorStop(1, '#1d6f9e');
    ctx.fillStyle = wg; ctx.fillRect(sx, wy, s, s * 0.18);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const wx = sx + ((hash(i * 13 + dist.index) * s + game.time * 22) % s);
      ctx.beginPath(); ctx.arc(wx, wy + 18 + (i % 3) * 34 * P.zoom, 20 * P.zoom, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    ctx.fillStyle = '#8a6238'; ctx.fillRect(sx, wy - 8, s, 10);
  }
  // Roads: avenues on a grid, sidewalks, centre dashes, crosswalks.
  const roadW = 54 * P.zoom;
  for (let k = 0; k <= 4; k++) {
    const rx = sx + (k * DISTRICT_SIZE / 4) * P.zoom;
    const ry = sy + (k * DISTRICT_SIZE / 4) * P.zoom;
    ctx.fillStyle = 'rgba(245,240,225,0.75)';
    ctx.fillRect(rx - roadW / 2 - 6, sy, roadW + 12, s);
    ctx.fillRect(sx, ry - roadW / 2 - 6, s, roadW + 12);
    ctx.fillStyle = '#3c4356';
    ctx.fillRect(rx - roadW / 2, sy, roadW, s);
    ctx.fillRect(sx, ry - roadW / 2, s, roadW);
    ctx.fillStyle = '#f7d154';
    for (let d = 0; d < s; d += 46 * P.zoom) {
      ctx.fillRect(rx - 2.5, sy + d, 5, 24 * P.zoom);
      ctx.fillRect(sx + d, ry - 2.5, 24 * P.zoom, 5);
    }
  }
  // Paper edge + district name carved into the ground.
  ctx.strokeStyle = 'rgba(255,252,240,0.9)'; ctx.lineWidth = 5; ctx.strokeRect(sx + 3, sy + 3, s - 6, s - 6);
  ctx.strokeStyle = 'rgba(60,50,35,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(sx + 9, sy + 9, s - 18, s - 18);
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.font = `bold ${Math.round(44 * P.zoom)}px Verdana`; ctx.textAlign = 'left';
  ctx.fillText(dist.name.toUpperCase(), sx + 26, sy + 58 * P.zoom);
  ctx.restore();
}

function drawBuilding(ctx, game, P, b, dist) {
  const p = entityPos(game, b.district, b.x, b.y);
  if (!P.visible(p.x, p.y, 220)) return;
  const sx = P.x(p.x), sy = P.y(p.y);
  const w = b.w * P.zoom, h = b.h * P.zoom, tall = b.tall * P.zoom;
  ctx.fillStyle = 'rgba(30,30,50,0.28)';
  ctx.beginPath(); ctx.ellipse(sx + w / 2 + 10, sy + h + 6, w * 0.62, 12 * P.zoom, 0, 0, 7); ctx.fill();
  // Front face, side face, roof: a little paper model of a building.
  ctx.fillStyle = shade(dist.accent, -18 + Math.round(b.tone * 30));
  ctx.fillRect(sx, sy - tall, w, h + tall);
  ctx.fillStyle = shade(dist.accent, -52);
  ctx.beginPath();
  ctx.moveTo(sx + w, sy - tall); ctx.lineTo(sx + w + 16 * P.zoom, sy - tall - 12 * P.zoom);
  ctx.lineTo(sx + w + 16 * P.zoom, sy + h - 12 * P.zoom); ctx.lineTo(sx + w, sy + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(dist.roof, Math.round(b.tone * 36) - 10);
  ctx.beginPath();
  ctx.moveTo(sx, sy - tall); ctx.lineTo(sx + 16 * P.zoom, sy - tall - 12 * P.zoom);
  ctx.lineTo(sx + w + 16 * P.zoom, sy - tall - 12 * P.zoom); ctx.lineTo(sx + w, sy - tall); ctx.closePath(); ctx.fill();
  // Windows, some lit.
  const cols = Math.max(2, Math.floor(w / 20)), rows = Math.max(2, Math.floor((h + tall) / 24));
  for (let cx = 0; cx < cols; cx++) for (let ry = 0; ry < rows; ry++) {
    const lit = hash(b.seed + cx * 31 + ry * 57) > 0.45;
    ctx.fillStyle = lit ? 'rgba(255,226,140,0.95)' : 'rgba(25,35,60,0.75)';
    ctx.fillRect(sx + 7 + cx * (w - 12) / cols, sy - tall + 8 + ry * (h + tall - 14) / rows, 9 * P.zoom, 11 * P.zoom);
  }
  if (hash(b.seed) > 0.72) { // rooftop sign dot
    ctx.fillStyle = '#ff5a7a'; ctx.beginPath();
    ctx.arc(sx + w / 2, sy - tall - 14 * P.zoom, 6 * P.zoom, 0, 7); ctx.fill();
  }
}

function drawProp(ctx, game, P, prop, dist) {
  const p = entityPos(game, prop.district, prop.x, prop.y);
  if (!P.visible(p.x, p.y, 90)) return;
  const sx = P.x(p.x), sy = P.y(p.y), s = prop.s * P.zoom;
  ctx.fillStyle = 'rgba(30,40,30,0.25)';
  ctx.beginPath(); ctx.ellipse(sx + 6, sy + 4, 20 * s, 7 * s, 0, 0, 7); ctx.fill();
  if (dist.biome === 'desert' || dist.biome === 'mesa') {
    ctx.fillStyle = '#3f8a5a'; roundRect(ctx, sx - 5 * s, sy - 42 * s, 10 * s, 44 * s, 5 * s); ctx.fill();
    roundRect(ctx, sx - 20 * s, sy - 30 * s, 9 * s, 20 * s, 4 * s); ctx.fill();
    roundRect(ctx, sx + 11 * s, sy - 36 * s, 9 * s, 24 * s, 4 * s); ctx.fill();
  } else if (dist.biome === 'snow') {
    ctx.fillStyle = '#2e6e5e';
    ctx.beginPath(); ctx.moveTo(sx, sy - 56 * s); ctx.lineTo(sx - 20 * s, sy); ctx.lineTo(sx + 20 * s, sy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(sx, sy - 56 * s); ctx.lineTo(sx - 9 * s, sy - 34 * s); ctx.lineTo(sx + 9 * s, sy - 34 * s); ctx.closePath(); ctx.fill();
  } else if (dist.biome === 'neon' || dist.biome === 'obsidian' || dist.biome === 'astral') {
    ctx.strokeStyle = '#2c2c3c'; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 44 * s); ctx.stroke();
    const glow = ctx.createRadialGradient(sx, sy - 50 * s, 2, sx, sy - 50 * s, 30 * s);
    glow.addColorStop(0, 'rgba(255,214,120,0.95)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy - 50 * s, 30 * s, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = '#7a5230'; ctx.fillRect(sx - 4 * s, sy - 22 * s, 8 * s, 24 * s);
    const greens = ['#3d9a50', '#57b25e', '#2e7d46', '#7fc24a'];
    ctx.fillStyle = greens[Math.floor(prop.tone * 4) % 4];
    ctx.beginPath(); ctx.arc(sx, sy - 40 * s, 24 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.arc(sx - 8 * s, sy - 50 * s, 13 * s, 0, 7); ctx.fill();
    if (dist.biome === 'orchard') {
      ctx.fillStyle = '#ff8a3c';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(sx + (hash(prop.x + i) - 0.5) * 34 * s, sy - 40 * s + (hash(prop.y + i) - 0.5) * 30 * s, 4 * s, 0, 7); ctx.fill(); }
    }
  }
}

const LANDMARK_DRAW = {
  tower(ctx, sx, sy, s, c) { ctx.fillStyle = c; ctx.fillRect(sx - 15 * s, sy - 96 * s, 30 * s, 96 * s); ctx.beginPath(); ctx.moveTo(sx - 20 * s, sy - 96 * s); ctx.lineTo(sx, sy - 128 * s); ctx.lineTo(sx + 20 * s, sy - 96 * s); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(sx, sy - 78 * s, 11 * s, 0, 7); ctx.fill(); ctx.strokeStyle = '#334'; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.moveTo(sx, sy - 78 * s); ctx.lineTo(sx, sy - 87 * s); ctx.moveTo(sx, sy - 78 * s); ctx.lineTo(sx + 7 * s, sy - 74 * s); ctx.stroke(); },
  lighthouse(ctx, sx, sy, s, c) { for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#f4f0e6' : '#d94f4f'; ctx.fillRect(sx - 14 * s + i * 1.5 * s, sy - (i + 1) * 26 * s, 28 * s - i * 3 * s, 26 * s); } ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(sx, sy - 112 * s, 10 * s, 0, 7); ctx.fill(); },
  market(ctx, sx, sy, s, c) { ctx.fillStyle = '#8a6238'; ctx.fillRect(sx - 42 * s, sy - 34 * s, 84 * s, 34 * s); for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#f4f0e6' : c; ctx.beginPath(); ctx.moveTo(sx - 48 * s + i * 16 * s, sy - 34 * s); ctx.lineTo(sx - 40 * s + i * 16 * s, sy - 58 * s); ctx.lineTo(sx - 32 * s + i * 16 * s, sy - 34 * s); ctx.closePath(); ctx.fill(); } },
  dome(ctx, sx, sy, s, c) { ctx.fillStyle = c; ctx.fillRect(sx - 36 * s, sy - 40 * s, 72 * s, 40 * s); ctx.beginPath(); ctx.arc(sx, sy - 40 * s, 34 * s, Math.PI, 0); ctx.fill(); ctx.strokeStyle = '#334'; ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.moveTo(sx + 6 * s, sy - 62 * s); ctx.lineTo(sx + 44 * s, sy - 92 * s); ctx.stroke(); },
  windmill(ctx, sx, sy, s, c) { ctx.fillStyle = '#f0e6d2'; ctx.beginPath(); ctx.moveTo(sx - 20 * s, sy); ctx.lineTo(sx - 10 * s, sy - 78 * s); ctx.lineTo(sx + 10 * s, sy - 78 * s); ctx.lineTo(sx + 20 * s, sy); ctx.closePath(); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 7 * s; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; ctx.beginPath(); ctx.moveTo(sx, sy - 78 * s); ctx.lineTo(sx + Math.cos(a) * 42 * s, sy - 78 * s + Math.sin(a) * 42 * s); ctx.stroke(); } },
  gate(ctx, sx, sy, s, c) { ctx.fillStyle = c; ctx.fillRect(sx - 44 * s, sy - 72 * s, 16 * s, 72 * s); ctx.fillRect(sx + 28 * s, sy - 72 * s, 16 * s, 72 * s); ctx.fillRect(sx - 50 * s, sy - 86 * s, 100 * s, 18 * s); },
  arch(ctx, sx, sy, s, c) { ctx.strokeStyle = c; ctx.lineWidth = 13 * s; ctx.beginPath(); ctx.arc(sx, sy, 44 * s, Math.PI, 0); ctx.stroke(); ctx.lineWidth = 6 * s; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(sx + i * 18 * s, sy - Math.sqrt(Math.max(0, 44 * 44 - (i * 18) ** 2)) * s); ctx.lineTo(sx + i * 18 * s, sy); ctx.stroke(); } },
  crane(ctx, sx, sy, s, c) { ctx.strokeStyle = c; ctx.lineWidth = 8 * s; ctx.beginPath(); ctx.moveTo(sx - 10 * s, sy); ctx.lineTo(sx - 10 * s, sy - 96 * s); ctx.lineTo(sx + 52 * s, sy - 96 * s); ctx.stroke(); ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(sx + 40 * s, sy - 96 * s); ctx.lineTo(sx + 40 * s, sy - 56 * s); ctx.stroke(); ctx.fillStyle = '#c96f3f'; ctx.fillRect(sx + 24 * s, sy - 56 * s, 32 * s, 24 * s); },
  dock(ctx, sx, sy, s, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(sx, sy - 66 * s, 52 * s, 24 * s, 0, 0, 7); ctx.fill(); ctx.fillRect(sx - 20 * s, sy - 46 * s, 40 * s, 16 * s); ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.moveTo(sx, sy - 30 * s); ctx.lineTo(sx, sy); ctx.stroke(); },
  glasshouse(ctx, sx, sy, s, c) { ctx.fillStyle = 'rgba(160,225,210,0.85)'; ctx.beginPath(); ctx.arc(sx, sy, 46 * s, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 4 * s; for (let i = 0; i <= 4; i++) { const a = Math.PI + i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * 46 * s, sy + Math.sin(a) * 46 * s); ctx.stroke(); } },
};
function drawLandmark(ctx, game, P, lm, isTarget) {
  const p = entityPos(game, lm.district, lm.x, lm.y);
  if (!P.visible(p.x, p.y, 260)) return;
  const sx = P.x(p.x), sy = P.y(p.y), s = P.zoom;
  const dist = game.world.districts[lm.district];
  ctx.fillStyle = 'rgba(30,30,50,0.30)';
  ctx.beginPath(); ctx.ellipse(sx + 8, sy + 8, 52 * s, 14 * s, 0, 0, 7); ctx.fill();
  // Plaza disc.
  ctx.fillStyle = 'rgba(255,250,232,0.92)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 2, 58 * s, 20 * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = dist.accent; ctx.lineWidth = 3; ctx.stroke();
  const draw = LANDMARK_DRAW[lm.kind] || ((c2, x, y, s2, col) => {
    c2.fillStyle = col; c2.fillRect(x - 34 * s2, y - 62 * s2, 68 * s2, 62 * s2);
    c2.fillStyle = shade(col, -40);
    c2.beginPath(); c2.moveTo(x - 42 * s2, y - 62 * s2); c2.lineTo(x, y - 94 * s2); c2.lineTo(x + 42 * s2, y - 62 * s2); c2.closePath(); c2.fill();
    c2.fillStyle = '#fff3c9';
    for (let i = 0; i < 3; i++) c2.fillRect(x - 24 * s2 + i * 18 * s2, y - 48 * s2, 11 * s2, 15 * s2);
    c2.fillStyle = '#4a3520'; c2.fillRect(x - 8 * s2, y - 26 * s2, 16 * s2, 26 * s2);
  });
  draw(ctx, sx, sy, s, dist.accent);
  if (isTarget) {
    const pulse = 1 + Math.sin(game.time * 5) * 0.12;
    ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(sx, sy + 4, 74 * s * pulse, 26 * s * pulse, 0, 0, 7); ctx.stroke();
    // Bouncing parcel pin.
    const by = sy - 150 * s + Math.sin(game.time * 4) * 7;
    ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, by, 21 * s, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 10 * s, by + 16 * s); ctx.lineTo(sx, by + 34 * s); ctx.lineTo(sx + 10 * s, by + 16 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a5a00'; ctx.font = `bold ${Math.round(24 * s)}px Verdana`; ctx.textAlign = 'center';
    ctx.fillText('★', sx, by + 8 * s);
  }
  // Name pill — only near the camera or for the target, so labels never
  // stack into clutter; distant landmarks read as icons on the horizon.
  const nearCam = Math.hypot(p.x - game.cam.x, p.y - game.cam.y) < 460;
  if (!isTarget && !nearCam) return;
  ctx.font = `bold ${Math.max(13, Math.round(16 * s))}px Verdana`;
  const label = lm.name;
  const w = ctx.measureText(label).width + 22;
  ctx.fillStyle = isTarget ? 'rgba(120,72,0,0.94)' : 'rgba(22,30,52,0.88)';
  roundRect(ctx, sx - w / 2, sy + 22 * s, w, 26, 13); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText(label, sx, sy + 22 * s + 18);
}

export function drawPerson(ctx, sx, sy, s, opt) {
  const bob = Math.abs(Math.sin(opt.phase)) * 4 * s;
  const legSwing = Math.sin(opt.phase) * 13 * s * opt.moving;
  ctx.fillStyle = 'rgba(25,25,45,0.35)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 4 * s, 20 * s, 7 * s, 0, 0, 7); ctx.fill();
  // Legs + shoes.
  ctx.strokeStyle = opt.pants; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx - 6 * s, sy - 26 * s - bob); ctx.lineTo(sx - 7 * s + legSwing, sy - 2 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 6 * s, sy - 26 * s - bob); ctx.lineTo(sx + 7 * s - legSwing, sy - 2 * s); ctx.stroke();
  // Coat body.
  ctx.fillStyle = opt.coat;
  roundRect(ctx, sx - 16 * s, sy - 62 * s - bob, 32 * s, 40 * s, 12 * s); ctx.fill();
  ctx.fillStyle = shade(opt.coat.startsWith('#') ? opt.coat : '#888888', -34);
  roundRect(ctx, sx - 16 * s, sy - 34 * s - bob, 32 * s, 12 * s, 6 * s); ctx.fill();
  // Arms.
  ctx.strokeStyle = opt.coat; ctx.lineWidth = 8 * s;
  const armSwing = Math.sin(opt.phase) * 10 * s * opt.moving;
  ctx.beginPath(); ctx.moveTo(sx - 15 * s, sy - 54 * s - bob); ctx.lineTo(sx - 22 * s - armSwing, sy - 30 * s - bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 15 * s, sy - 54 * s - bob); ctx.lineTo(sx + 22 * s + armSwing, sy - 30 * s - bob); ctx.stroke();
  // Scarf + head + hair/hat.
  ctx.fillStyle = opt.scarf; roundRect(ctx, sx - 13 * s, sy - 68 * s - bob, 26 * s, 9 * s, 4 * s); ctx.fill();
  ctx.fillStyle = opt.skin; ctx.beginPath(); ctx.arc(sx, sy - 78 * s - bob, 14 * s, 0, 7); ctx.fill();
  ctx.fillStyle = opt.hair;
  ctx.beginPath(); ctx.arc(sx, sy - 84 * s - bob, 14.5 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(sx - 15 * s, sy - 86 * s - bob, 30 * s, 5 * s);
  ctx.fillStyle = '#26304a';
  const look = (opt.dirX || 0) * 4 * s;
  ctx.beginPath(); ctx.arc(sx - 5 * s + look, sy - 77 * s - bob, 2.2 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 5 * s + look, sy - 77 * s - bob, 2.2 * s, 0, 7); ctx.fill();
  if (opt.parcel) {
    ctx.fillStyle = '#c98a45'; roundRect(ctx, sx + 12 * s, sy - 58 * s - bob, 26 * s, 22 * s, 3 * s); ctx.fill();
    ctx.strokeStyle = '#8a5a24'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(sx + 25 * s, sy - 58 * s - bob); ctx.lineTo(sx + 25 * s, sy - 36 * s - bob);
    ctx.moveTo(sx + 12 * s, sy - 47 * s - bob); ctx.lineTo(sx + 38 * s, sy - 47 * s - bob); ctx.stroke();
  }
  if (opt.ring) {
    ctx.strokeStyle = 'rgba(255,210,60,0.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(sx, sy + 5 * s, 30 * s, 11 * s, 0, 0, 7); ctx.stroke();
  }
}

export function drawCar(ctx, sx, sy, s, angle, color, label) {
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(25,25,45,0.38)';
  ctx.beginPath(); ctx.ellipse(4 * s, 10 * s, 52 * s, 24 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#1d2233';
  for (const [wx, wy] of [[-34, -24], [30, -24], [-34, 16], [30, 16]]) {
    roundRect(ctx, wx * s, wy * s, 20 * s, 11 * s, 4 * s); ctx.fill();
  }
  const body = ctx.createLinearGradient(0, -26 * s, 0, 26 * s);
  body.addColorStop(0, shade(color, 44)); body.addColorStop(0.5, color); body.addColorStop(1, shade(color, -40));
  ctx.fillStyle = body;
  roundRect(ctx, -52 * s, -25 * s, 104 * s, 50 * s, 16 * s); ctx.fill();
  ctx.fillStyle = 'rgba(190,230,250,0.95)';
  roundRect(ctx, -22 * s, -19 * s, 42 * s, 38 * s, 10 * s); ctx.fill();
  ctx.fillStyle = shade(color, -18);
  roundRect(ctx, -8 * s, -20 * s, 16 * s, 40 * s, 6 * s); ctx.fill();
  ctx.fillStyle = '#ffe9a0';
  ctx.beginPath(); ctx.arc(50 * s, -15 * s, 6 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(50 * s, 15 * s, 6 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff5a5a';
  ctx.fillRect(-54 * s, -18 * s, 5 * s, 10 * s); ctx.fillRect(-54 * s, 8 * s, 5 * s, 10 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -46 * s, -4 * s, 26 * s, 8 * s, 4 * s); ctx.fill();
  ctx.restore();
  if (label) {
    ctx.font = 'bold 15px Verdana';
    const w = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(22,30,52,0.88)';
    roundRect(ctx, sx - w / 2, sy - 58 * s, w, 24, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(label, sx, sy - 58 * s + 17);
  }
}

function drawRoute(ctx, game, P) {
  const target = game.questTargetPos;
  if (!target) return;
  const pts = [{ x: game.player.x, y: game.player.y }];
  // Route bends at the crease when the target sits on folded paper.
  if (game.fold.foldedDistrict >= 0 && target.district === game.fold.foldedDistrict) {
    const o = districtOrigin(game.fold.foldedDistrict);
    const landingX = o.x + game.fold.offsetX;
    const creaseX = landingX > game.player.x ? landingX : landingX + DISTRICT_SIZE;
    pts.push({ x: creaseX, y: (game.player.y + target.y) / 2 });
  }
  pts.push({ x: target.x, y: target.y });
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [width, style] of [[13, 'rgba(120,72,0,0.55)'], [8, '#ffd23c']]) {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    ctx.setLineDash([26, 18]); ctx.lineDashOffset = -game.time * 90;
    ctx.beginPath();
    pts.forEach((p, i) => { const sx = P.x(p.x), sy = P.y(p.y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Distance chip midway.
  const mid = pts[Math.floor(pts.length / 2)];
  const dist = Math.round(Math.hypot(target.x - game.player.x, target.y - game.player.y) / 10);
  const label = `ROUTE ${dist} m →`;
  ctx.font = 'bold 17px Verdana';
  const w = ctx.measureText(label).width + 24;
  const mx = P.x((game.player.x + target.x) / 2), my = P.y((game.player.y + target.y) / 2) - 26;
  ctx.fillStyle = 'rgba(120,72,0,0.95)';
  roundRect(ctx, mx - w / 2, my - 16, w, 30, 15); ctx.fill();
  ctx.fillStyle = '#ffe9a0'; ctx.textAlign = 'center'; ctx.fillText(label, mx, my + 6);
  ctx.restore();
}

function drawFoldCrease(ctx, game, P) {
  const fold = game.fold;
  if (fold.foldedDistrict < 0) return;
  const o = districtOrigin(fold.foldedDistrict);
  const landingX = o.x + fold.offsetX, landingY = o.y + fold.offsetY;
  const anchor = districtOrigin(fold.anchorDistrict);
  const east = landingX >= anchor.x; // folded page lies east of the anchor
  const cx = P.x(creaseWorldX(game)), top = P.y(landingY), bottom = P.y(landingY + DISTRICT_SIZE);
  if (cx < -120 || cx > VIEW_W + 120) return;
  // Paper shadow spilling from the folded page.
  const shadowW = 90 + foldSqueeze(fold) * -30 + (fold.animating ? 60 : 0);
  const grad = ctx.createLinearGradient(cx, 0, cx + (east ? shadowW : -shadowW), 0);
  grad.addColorStop(0, 'rgba(35,30,60,0.50)'); grad.addColorStop(1, 'rgba(35,30,60,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(east ? cx : cx - shadowW, top, shadowW, bottom - top);
  // The crease itself: bright dashed fold line with stitch marks.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.setLineDash([22, 14]);
  ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, bottom); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(90,60,20,0.8)'; ctx.lineWidth = 2;
  for (let y = top + 24; y < bottom; y += 56) {
    ctx.beginPath(); ctx.moveTo(cx - 12, y); ctx.lineTo(cx + 12, y + 14); ctx.stroke();
  }
  // Folded page border (squeezed with the page mid-fold).
  ctx.save();
  if (fold.animating) {
    ctx.translate(cx, 0); ctx.scale(foldSqueeze(fold), 1); ctx.translate(-cx, 0);
  }
  ctx.strokeStyle = 'rgba(255,252,240,0.95)'; ctx.lineWidth = 7;
  ctx.strokeRect(P.x(landingX), top, DISTRICT_SIZE * P.zoom, bottom - top);
  ctx.restore();
  // Crease label, rotated along the fold.
  ctx.save();
  ctx.translate(cx + (east ? 26 : -26), (top + bottom) / 2 + 110);
  ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 21px Verdana'; ctx.textAlign = 'center';
  const label = `✂ FOLD CREASE — ${game.world.districts[fold.foldedDistrict].name} folded here`;
  const w = ctx.measureText(label).width + 30;
  ctx.fillStyle = 'rgba(90,45,120,0.94)';
  roundRect(ctx, -w / 2, -17, w, 34, 17); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, 0, 7);
  ctx.restore();
}

export function drawWorld(ctx, game) {
  const P = makeProjector(game);
  // Sky-paper backdrop beyond the atlas page.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#8ec9e8'); sky.addColorStop(0.55, '#cfe8d8'); sky.addColorStop(1, '#f2e3bb');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant district silhouettes on the horizon (depth layer).
  ctx.fillStyle = 'rgba(90,110,160,0.35)';
  for (let i = 0; i < 14; i++) {
    const bx = ((i * 173 - game.cam.x * 0.08) % (VIEW_W + 240) + VIEW_W + 240) % (VIEW_W + 240) - 120;
    const bh = 60 + hash(i * 7) * 110;
    ctx.fillRect(bx, 150 - bh, 86, bh);
    ctx.beginPath(); ctx.moveTo(bx - 6, 150 - bh); ctx.lineTo(bx + 43, 118 - bh); ctx.lineTo(bx + 92, 150 - bh); ctx.closePath(); ctx.fill();
  }
  // District grounds (folded one at its landing tile, ghost at its home).
  for (const dist of game.world.districts) {
    if (dist.index === game.fold.foldedDistrict) {
      drawDistrictGround(ctx, game, P, dist, dist.x, dist.y, true);
      drawDistrictGround(ctx, game, P, dist, dist.x + game.fold.offsetX, dist.y + game.fold.offsetY, false);
    } else {
      drawDistrictGround(ctx, game, P, dist, dist.x, dist.y, false);
    }
  }
  for (const prop of game.world.props) drawProp(ctx, game, P, prop, game.world.districts[prop.district]);
  const sortedBuildings = game.world.buildings
    .filter(b => P.visible(entityPos(game, b.district, b.x, b.y).x, entityPos(game, b.district, b.x, b.y).y, 260))
    .sort((a, b) => a.y - b.y);
  for (const b of sortedBuildings) drawBuilding(ctx, game, P, b, game.world.districts[b.district]);

  const targetId = game.quest.phase === 'pickup' ? game.quest.fromId : game.quest.toId;
  for (const lm of game.world.landmarks) drawLandmark(ctx, game, P, lm, lm.id === targetId);

  drawFoldCrease(ctx, game, P);
  drawRoute(ctx, game, P);

  // Traffic + parked vehicles.
  for (const car of game.traffic) {
    const p = entityPos(game, car.district, car.x, car.y);
    if (P.visible(p.x, p.y, 160)) drawCar(ctx, P.x(p.x), P.y(p.y), P.zoom * 0.92, car.angle, car.color, null);
  }
  for (const v of game.vehicles) {
    if (v === game.playerVehicle) continue;
    const p = entityPos(game, v.district, v.x, v.y);
    if (!P.visible(p.x, p.y, 200)) continue;
    const near = Math.hypot(p.x - game.player.x, p.y - game.player.y) < 95 && !game.playerVehicle;
    drawCar(ctx, P.x(p.x), P.y(p.y), P.zoom * 1.05, v.angle, v.color, near ? 'E — drive' : v.name);
  }
  // Pedestrians.
  for (const npc of game.npcs) {
    const p = entityPos(game, npc.district, npc.x, npc.y);
    if (!P.visible(p.x, p.y, 120)) continue;
    drawPerson(ctx, P.x(p.x), P.y(p.y), P.zoom * 0.86, {
      coat: npc.coat, pants: npc.pants, scarf: npc.scarf, skin: npc.skin, hair: npc.hair,
      phase: npc.phase, moving: 1, dirX: Math.cos(npc.angle),
    });
  }
  // Player (or the vehicle being driven) — big foreground hero.
  if (game.playerVehicle) {
    const v = game.playerVehicle;
    drawCar(ctx, P.x(game.player.x), P.y(game.player.y), P.zoom * 1.38, v.angle, v.color, 'YOU — driving');
  } else {
    drawPerson(ctx, P.x(game.player.x), P.y(game.player.y), P.zoom * 1.5, {
      coat: '#d94f4f', pants: '#2e4a7a', scarf: '#ffd23c', skin: '#f2c49b', hair: '#3a2a1c',
      phase: game.player.phase, moving: game.player.moving ? 1 : 0,
      dirX: game.player.dirX, parcel: game.quest.carrying, ring: true,
    });
    ctx.font = 'bold 16px Verdana'; ctx.textAlign = 'center';
    const label = game.quest.carrying ? 'YOU 📦' : 'YOU';
    const w = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(160,40,40,0.94)';
    roundRect(ctx, P.x(game.player.x) - w / 2, P.y(game.player.y) - 156 * P.zoom, w, 26, 13); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, P.x(game.player.x), P.y(game.player.y) - 156 * P.zoom + 18);
  }
  // Day-cycle tint (kept gentle; screenshots stage a bright morning).
  const t = game.dayT; // 0 dawn .. 1 dusk
  if (t > 0.72) {
    ctx.fillStyle = `rgba(70,50,120,${(t - 0.72) * 0.85})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (t < 0.12) {
    ctx.fillStyle = `rgba(255,170,90,${(0.12 - t) * 1.1})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
