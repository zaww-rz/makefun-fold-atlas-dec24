// HUD, minimap and the full atlas map: the twist banner, quest card, fold
// charges, vehicle fuel, and a map that shows the folded district moved.
import { DISTRICT_SIZE, GRID_COLS, GRID_ROWS, WORLD_W, WORLD_H } from './world-data.js';
import { VIEW_W, VIEW_H } from './render-world.js';
import { questLabel, DELIVERIES_TO_WIN } from './quest-system.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(18,26,48,0.92)') {
  ctx.fillStyle = 'rgba(0,0,0,0.30)'; roundRect(ctx, x + 4, y + 5, w, h, 16); ctx.fill();
  ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}

export function drawMinimap(ctx, game, x, y, w, h, big = false) {
  panel(ctx, x - 8, y - 8, w + 16, h + 16, 'rgba(245,240,222,0.97)');
  const sx = w / WORLD_W, sy = h / WORLD_H;
  for (const dist of game.world.districts) {
    const dx = x + dist.x * sx, dy = y + dist.y * sy;
    const dw = DISTRICT_SIZE * sx, dh = DISTRICT_SIZE * sy;
    const isFolded = dist.index === game.fold.foldedDistrict;
    ctx.fillStyle = dist.ground;
    ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = 'rgba(70,60,40,0.6)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(dx, dy, dw, dh);
    if (isFolded) {
      ctx.fillStyle = 'rgba(245,240,222,0.88)'; ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = '#7a3fa0'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2.5;
      ctx.strokeRect(dx + 3, dy + 3, dw - 6, dh - 6); ctx.setLineDash([]);
      // Folded copy drawn at its landing tile with a purple paper edge.
      const lx = x + (dist.x + game.fold.offsetX) * sx, ly = y + (dist.y + game.fold.offsetY) * sy;
      ctx.fillStyle = dist.ground; ctx.fillRect(lx, ly, dw, dh);
      ctx.strokeStyle = '#7a3fa0'; ctx.lineWidth = 4; ctx.strokeRect(lx, ly, dw, dh);
      ctx.font = `bold ${big ? 17 : 11.5}px Verdana`; ctx.textAlign = 'center';
      const foldLabel = big ? `${dist.name} — FOLDED HERE` : 'FOLDED HERE';
      const flw = ctx.measureText(foldLabel).width + 22;
      ctx.fillStyle = '#7a3fa0';
      roundRect(ctx, lx + dw / 2 - flw / 2, ly + dh - (big ? 40 : 28), flw, big ? 28 : 21, 10); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(foldLabel, lx + dw / 2, ly + dh - (big ? 20 : 13));
      // Arrow from home tile to folded tile.
      ctx.strokeStyle = '#7a3fa0'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(dx + dw / 2, dy + dh / 2); ctx.lineTo(lx + dw / 2, ly + dh / 2); ctx.stroke();
      const ang = Math.atan2(ly - dy, lx - dx);
      ctx.fillStyle = '#7a3fa0';
      ctx.beginPath();
      ctx.moveTo(lx + dw / 2, ly + dh / 2);
      ctx.lineTo(lx + dw / 2 - Math.cos(ang - 0.45) * 16, ly + dh / 2 - Math.sin(ang - 0.45) * 16);
      ctx.lineTo(lx + dw / 2 - Math.cos(ang + 0.45) * 16, ly + dh / 2 - Math.sin(ang + 0.45) * 16);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(30,35,55,0.92)';
    ctx.font = `bold ${big ? 16 : 10.5}px Verdana`; ctx.textAlign = 'center';
    const words = dist.name.split(' ');
    ctx.fillText(words[0], dx + dw / 2, dy + dh / 2 - (big ? 2 : 0));
    if (big) ctx.fillText(words.slice(1).join(' '), dx + dw / 2, dy + dh / 2 + 17);
  }
  // Landmark dots.
  ctx.fillStyle = 'rgba(40,45,70,0.75)';
  for (const lm of game.world.landmarks) {
    let lx = lm.x, ly = lm.y;
    if (lm.district === game.fold.foldedDistrict) { lx += game.fold.offsetX; ly += game.fold.offsetY; }
    ctx.beginPath(); ctx.arc(x + lx * sx, y + ly * sy, big ? 3.4 : 2.2, 0, 7); ctx.fill();
  }
  // Route on the map.
  const target = game.questTargetPos;
  if (target) {
    ctx.strokeStyle = '#e8a100'; ctx.lineWidth = big ? 5 : 3.5; ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(x + game.player.x * sx, y + game.player.y * sy);
    ctx.lineTo(x + target.x * sx, y + target.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + target.x * sx, y + target.y * sy, big ? 13 : 9, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8a5a00'; ctx.font = `bold ${big ? 16 : 12}px Verdana`; ctx.textAlign = 'center';
    ctx.fillText('★', x + target.x * sx, y + target.y * sy + (big ? 6 : 4));
  }
  // Player arrow.
  const px = x + game.player.x * sx, py = y + game.player.y * sy;
  ctx.fillStyle = '#d92b2b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py, big ? 11 : 8, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `bold ${big ? 13 : 10}px Verdana`; ctx.textAlign = 'center';
  ctx.fillText('YOU', px, py - (big ? 18 : 14));
  ctx.font = `bold ${big ? 19 : 13}px Verdana`; ctx.textAlign = 'left';
  const mapTitle = big ? 'ATLAS MAP — 12 districts · ★ = delivery target · purple = folded' : 'MAP · M = atlas';
  const mtw = ctx.measureText(mapTitle).width + 24;
  ctx.fillStyle = 'rgba(18,26,48,0.94)';
  roundRect(ctx, x - 8, y - (big ? 46 : 38), mtw, big ? 32 : 26, 12); ctx.fill();
  ctx.fillStyle = '#ffe9a0';
  ctx.fillText(mapTitle, x + 4, y - (big ? 24 : 20));
}

export function drawHud(ctx, game) {
  // Twist banner across the top.
  const banner = ctx.createLinearGradient(0, 0, VIEW_W, 0);
  banner.addColorStop(0, '#5a2d82'); banner.addColorStop(0.5, '#8a3fa0'); banner.addColorStop(1, '#c94f6d');
  ctx.fillStyle = banner; ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, 60, VIEW_W, 4);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px Verdana';
  ctx.fillText('FOLD ATLAS', 22, 43);
  ctx.font = 'bold 23px Verdana'; ctx.fillStyle = '#ffe9a0';
  ctx.fillText('FOLD THE WORLD — press F', 268, 42);
  ctx.font = 'bold 17px Verdana'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right';
  ctx.fillText('12 districts · 288 landmarks · 4,608 delivery routes', VIEW_W - 22, 40);

  // Quest card (left).
  panel(ctx, 18, 80, 392, 132);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23c'; ctx.font = 'bold 17px Verdana';
  ctx.fillText(game.quest.phase === 'pickup' ? '📦 DELIVERY TASK — PICK UP' : game.quest.phase === 'deliver' ? '📦 DELIVERY TASK — DELIVER' : '🏆 ATLAS COMPLETE', 36, 108);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px Verdana';
  const label = questLabel(game.quest, game.world);
  const words = label.split(' ');
  let line = '', ly = 138;
  for (const word of words) {
    if (ctx.measureText(line + word).width > 356 && line) { ctx.fillText(line, 36, ly); ly += 25; line = ''; }
    line += word + ' ';
  }
  ctx.fillText(line, 36, ly);
  ctx.font = 'bold 16px Verdana'; ctx.fillStyle = '#bfe3ff';
  const distName = game.world.districts[game.playerDistrict].name;
  ctx.fillText(`${distName} · ${game.quest.delivered}/${DELIVERIES_TO_WIN} delivered · score ${game.quest.score}`, 36, 198);

  // Fold charges + mode card (left, below quest).
  panel(ctx, 18, 224, 392, 86, 'rgba(74,36,110,0.94)');
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px Verdana';
  ctx.fillText('FOLD CHARGES', 36, 252);
  for (let i = 0; i < game.fold.maxCharges; i++) {
    const cx = 196 + i * 44, cy = 244;
    ctx.fillStyle = i < game.fold.charges ? '#ffd23c' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15); ctx.lineTo(cx + 15, cy); ctx.lineTo(cx, cy + 15); ctx.lineTo(cx - 15, cy);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a2d82'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.font = 'bold 15.5px Verdana'; ctx.fillStyle = '#f2d8ff';
  const foldNote = game.fold.foldedDistrict >= 0
    ? `${game.world.districts[game.fold.foldedDistrict].name} is folded beside you — F unfolds`
    : 'F folds the target district beside you · recharge at landmarks';
  ctx.fillText(foldNote, 36, 286);

  // Vehicle / speed card when driving; on-foot hint otherwise.
  if (game.playerVehicle) {
    panel(ctx, 18, 322, 392, 92, 'rgba(20,70,90,0.94)');
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 19px Verdana';
    ctx.fillText(`🚗 ${game.playerVehicle.name} — ${Math.round(game.player.speed / 6)} km/h`, 36, 352);
    ctx.font = 'bold 15px Verdana'; ctx.fillText('FUEL', 36, 382);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; roundRect(ctx, 96, 368, 250, 17, 8); ctx.fill();
    ctx.fillStyle = game.playerVehicle.fuel > 25 ? '#57d977' : '#ff5a5a';
    roundRect(ctx, 96, 368, 250 * Math.max(0, game.playerVehicle.fuel) / 100, 17, 8); ctx.fill();
    ctx.fillStyle = '#d8f4ff'; ctx.font = 'bold 14.5px Verdana';
    ctx.fillText('E = get out · fuel refills at landmarks', 36, 406);
  }

  // Minimap (right).
  drawMinimap(ctx, game, VIEW_W - 348, 96, 316, 237);

  // Clock + toast.
  panel(ctx, VIEW_W - 348, 352, 316, 52);
  const mins = Math.floor(game.quest.elapsed);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px Verdana'; ctx.textAlign = 'left';
  ctx.fillText(`⏱ ${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}   ${game.dayLabel}`, VIEW_W - 330, 386);
  if (game.toast && game.time < game.toastUntil) {
    ctx.font = 'bold 21px Verdana';
    const w = ctx.measureText(game.toast).width + 44;
    panel(ctx, VIEW_W / 2 - w / 2, 80, w, 46, 'rgba(120,72,0,0.95)');
    ctx.fillStyle = '#ffe9a0'; ctx.textAlign = 'center';
    ctx.fillText(game.toast, VIEW_W / 2, 110);
  }

  // Controls footer.
  ctx.fillStyle = 'rgba(14,20,38,0.92)'; ctx.fillRect(0, VIEW_H - 44, VIEW_W, 44);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 17.5px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows — walk & drive    E — enter / leave vehicle    F — FOLD THE WORLD    M — atlas map    N — sound    Shift — run', VIEW_W / 2, VIEW_H - 16);

  // Onboarding card for the first seconds.
  if (game.time < 9 && !game.shot) {
    panel(ctx, VIEW_W / 2 - 330, 150, 660, 150, 'rgba(18,26,48,0.94)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23c'; ctx.font = 'bold 27px Verdana';
    ctx.fillText('The atlas is paper. Fold it.', VIEW_W / 2, 196);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 19px Verdana';
    ctx.fillText('Follow the gold route to the ★ landmark. Press F to fold', VIEW_W / 2, 232);
    ctx.fillText('its whole district beside you — then walk or drive across.', VIEW_W / 2, 260);
  }

  // Win overlay.
  if (game.quest.won) {
    ctx.fillStyle = 'rgba(16,22,44,0.72)'; ctx.fillRect(0, 64, VIEW_W, VIEW_H - 108);
    panel(ctx, VIEW_W / 2 - 360, 210, 720, 270, 'rgba(74,36,110,0.97)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23c'; ctx.font = 'bold 44px Verdana';
    ctx.fillText('🏆 ATLAS COMPLETE!', VIEW_W / 2, 292);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px Verdana';
    ctx.fillText(`${game.quest.delivered} deliveries · ${game.fold.foldsUsed} folds · score ${game.quest.score}`, VIEW_W / 2, 348);
    ctx.font = 'bold 20px Verdana';
    ctx.fillText('Press R to fold a fresh atlas and play again', VIEW_W / 2, 402);
  }
}

export function drawBigMap(ctx, game) {
  ctx.fillStyle = 'rgba(12,18,36,0.96)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawMinimap(ctx, game, 150, 138, 980, 470, true);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('M / Esc — close map · F folds the ★ district beside you · gold line = your route', VIEW_W / 2, 676);
}
