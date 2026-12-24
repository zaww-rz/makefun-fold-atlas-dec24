// The fold: a distant district is folded beside the player's district like a
// page of a paper atlas. Adjacency really changes: landmarks, buildings,
// vehicles and the player all use the same transform, so the folded district
// can be walked or driven into across the crease, and the old route closes.
import { DISTRICT_SIZE, GRID_COLS, districtOrigin } from './world-data.js';

export function createFoldState() {
  return {
    foldedDistrict: -1,      // district currently folded beside the player
    anchorDistrict: -1,      // player district it is folded next to
    offsetX: 0, offsetY: 0,  // current animated offset applied to that district
    fromX: 0, fromY: 0, toX: 0, toY: 0,
    anim: 1,                 // 0..1 fold animation progress
    animating: false,
    charges: 3, maxCharges: 3,
    foldsUsed: 0,
  };
}

// Where a district lands when folded beside the anchor: the east or west
// neighbouring tile, whichever puts the focus landmark closer to the player
// (folding must never make the target farther). It overlaps that tile on
// paper — that is the point of folding an atlas page over.
export function foldTargetOffset(foldedDistrict, anchorDistrict, focus = null, player = null) {
  const from = districtOrigin(foldedDistrict);
  const anchor = districtOrigin(anchorDistrict);
  const anchorCol = anchorDistrict % GRID_COLS;
  const candidates = [];
  if (anchorCol < GRID_COLS - 1) candidates.push(anchor.x + DISTRICT_SIZE);
  if (anchorCol > 0) candidates.push(anchor.x - DISTRICT_SIZE);
  let landingX = candidates[0];
  if (focus && player && candidates.length > 1) {
    let best = Infinity;
    for (const cx of candidates) {
      const fx = focus.x + (cx - from.x);
      const fy = focus.y + (anchor.y - from.y);
      const d = Math.hypot(fx - player.x, fy - player.y);
      if (d < best) { best = d; landingX = cx; }
    }
  }
  return { x: landingX - from.x, y: anchor.y - from.y };
}

export function startFold(fold, targetDistrict, anchorDistrict, focus = null, player = null) {
  if (targetDistrict === anchorDistrict || fold.animating) return false;
  if (fold.foldedDistrict === targetDistrict) return unfold(fold);
  if (fold.charges <= 0) return false;
  const target = foldTargetOffset(targetDistrict, anchorDistrict, focus, player);
  fold.foldedDistrict = targetDistrict;
  fold.anchorDistrict = anchorDistrict;
  fold.fromX = 0; fold.fromY = 0;
  fold.toX = target.x; fold.toY = target.y;
  fold.offsetX = 0; fold.offsetY = 0;
  fold.anim = 0; fold.animating = true;
  fold.charges -= 1; fold.foldsUsed += 1;
  return true;
}

export function unfold(fold) {
  if (fold.foldedDistrict < 0 || fold.animating) return false;
  fold.fromX = fold.offsetX; fold.fromY = fold.offsetY;
  fold.toX = 0; fold.toY = 0;
  fold.anim = 0; fold.animating = true; fold.unfolding = true;
  return true;
}

export function stepFold(fold, dt) {
  if (!fold.animating) return;
  fold.anim = Math.min(1, fold.anim + dt / 0.95);
  const t = fold.anim;
  const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  fold.offsetX = fold.fromX + (fold.toX - fold.fromX) * ease;
  fold.offsetY = fold.fromY + (fold.toY - fold.fromY) * ease;
  if (fold.anim >= 1) {
    fold.animating = false;
    if (fold.unfolding) {
      fold.unfolding = false;
      fold.foldedDistrict = -1; fold.anchorDistrict = -1;
      fold.offsetX = 0; fold.offsetY = 0;
    }
  }
}

// Effective world position of anything belonging to a district.
export function effectivePos(fold, district, x, y) {
  if (district === fold.foldedDistrict) return { x: x + fold.offsetX, y: y + fold.offsetY };
  return { x, y };
}
// Inverse: which district's paper is under an effective position?
export function districtUnder(fold, x, y, districtAtFn) {
  if (fold.foldedDistrict >= 0 && !fold.unfolding) {
    const o = districtOrigin(fold.foldedDistrict);
    const lx = o.x + fold.offsetX, ly = o.y + fold.offsetY;
    if (x >= lx && x < lx + DISTRICT_SIZE && y >= ly && y < ly + DISTRICT_SIZE) return fold.foldedDistrict;
  }
  return districtAtFn(x, y);
}
// Paper squeeze while a page is mid-fold (1 = flat, ~0.25 = edge-on).
export function foldSqueeze(fold) {
  if (!fold.animating) return 1;
  return 1 - Math.sin(fold.anim * Math.PI) * 0.72;
}
export function rechargeFold(fold, amount = 1) {
  const before = fold.charges;
  fold.charges = Math.min(fold.maxCharges, fold.charges + amount);
  return fold.charges - before;
}
