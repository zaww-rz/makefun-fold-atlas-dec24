// FOLD ATLAS verification: real counts, fold adjacency, quest chain bot,
// vehicle speed, seed determinism, screenshot caps, badges, no-network.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWorld, worldCounts, routesFrom, districtAt } from './game/src/world-data.js';
import { createFoldState, startFold, stepFold, effectivePos, districtUnder } from './game/src/fold-mechanics.js';
import { createQuestState, nextQuest, questTarget, arriveAtTarget, DELIVERIES_TO_WIN } from './game/src/quest-system.js';

const root = dirname(fileURLToPath(import.meta.url));
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

const world = buildWorld(20261224);
const counts = worldCounts(world);
check('12 districts', counts.districts === 12, String(counts.districts));
check('288 landmarks', counts.landmarks === 288, String(counts.landmarks));
check('4,608 delivery routes', counts.routes === 4608, String(counts.routes));
check('routes unique + cross-district', (() => {
  const seen = new Set();
  for (const r of world.routes) {
    const key = r.from + '>' + r.to;
    if (seen.has(key)) return false;
    seen.add(key);
    if (world.landmarks[r.from].district === world.landmarks[r.to].district) return false;
  }
  return seen.size === 4608;
})());
check('every landmark has 16 routes', world.landmarks.every(l => routesFrom(world, l.id).length === 16));
check('24 landmarks per district', world.districts.every(d =>
  world.landmarks.filter(l => l.district === d.index).length === 24));
check('landmark names unique-ish', new Set(world.landmarks.map(l => l.name)).size >= 24);
check('buildings generated', counts.buildings > 400, String(counts.buildings));

// Fold really changes adjacency: far district lands beside the player.
{
  const fold = createFoldState();
  const player = { x: world.districts[5].x + 700, y: world.districts[5].y + 460 };
  const target = world.landmarks.filter(l => l.district === 11)
    .sort((a, b) => a.x - b.x)[0];
  const before = Math.hypot(target.x - player.x, target.y - player.y);
  check('fold starts', startFold(fold, 11, 5) === true);
  for (let i = 0; i < 90; i++) stepFold(fold, 1 / 60);
  const p = effectivePos(fold, target.district, target.x, target.y);
  const after = Math.hypot(p.x - player.x, p.y - player.y);
  check('fold cuts target distance', after < before * 0.45, `${Math.round(before)} -> ${Math.round(after)}`);
  check('folded paper is underfoot at landing', districtUnder(fold, p.x, p.y, districtAt) === 11);
  check('fold charge spent', fold.charges === 2);
}

// Quest chain bot: pickup -> deliver repeatedly until the win.
{
  const quest = createQuestState(4242);
  nextQuest(quest, world, world.landmarks[0].id);
  let steps = 0;
  while (!quest.won && steps < 100) {
    const target = questTarget(quest, world);
    if (!target) break;
    arriveAtTarget(quest, world);
    steps++;
  }
  check('quest bot wins the atlas', quest.won && quest.delivered === DELIVERIES_TO_WIN,
    `${quest.delivered} deliveries, score ${quest.score}, ${steps} arrivals`);
}

// Vehicle faster than foot (constants mirrored from main-game).
{
  const src = readFileSync(join(root, 'game/src/main-game.js'), 'utf8');
  const drive = Number(src.match(/fuel > 0 \? (\d+)/)[1]);
  const foot = Number(src.match(/k\.has\('shift'\) \? (\d+) : (\d+)/)[2]);
  check('vehicle faster than foot', drive > foot * 2, `drive ${drive} vs foot ${foot}`);
}

// Determinism: same seed, same world.
{
  const again = buildWorld(20261224);
  check('seed determinism', JSON.stringify(again.landmarks) === JSON.stringify(world.landmarks) &&
    JSON.stringify(again.routes) === JSON.stringify(world.routes));
  const other = buildWorld(99);
  check('different seed differs', JSON.stringify(other.landmarks) !== JSON.stringify(world.landmarks));
}

// Screenshot caps: 4 JPEGs, <=256KiB, 1280x720.
{
  const dir = join(root, 'screenshots');
  const files = existsSync(dir) ? readdirSync(dir).filter(f => /\.jpe?g$/i.test(f)).sort() : [];
  check('4 screenshots', files.length === 4, files.join(', '));
  for (const f of files) {
    const buf = readFileSync(join(dir, f));
    check(`${f} <= 256KiB`, buf.length <= 262144, `${buf.length} bytes`);
    // JPEG SOF0/SOF2 dimensions.
    let w = 0, h = 0;
    for (let i = 2; i < buf.length - 9; i++) {
      if (buf[i] === 0xff && (buf[i + 1] === 0xc0 || buf[i + 1] === 0xc2)) {
        h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break;
      }
    }
    check(`${f} 1280x720`, w === 1280 && h === 720, `${w}x${h}`);
  }
}

// Badges + no network in game/.
{
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const slug = 'best-open-world-game-20261224-0000';
  const repo = 'zaww-rz/makefun-fold-atlas-dec24';
  check('3 live badges', readme.includes(`make.fun/badge/${slug}.svg`) &&
    readme.includes(`make.fun/badge/${slug}/${repo}/rank.svg`) &&
    readme.includes(`make.fun/badge/${slug}/${repo}/reward.svg`) &&
    !readme.includes('shields.io'));
  const gameFiles = [];
  (function walk(d) {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p); else gameFiles.push(p);
    }
  })(join(root, 'game'));
  let network = [];
  let authored = 0;
  for (const f of gameFiles) {
    const text = readFileSync(f, 'utf8');
    authored += statSync(f).size;
    if (/https?:\/\/|fetch\(|XMLHttpRequest|WebSocket/.test(text)) network.push(f);
  }
  authored += statSync(join(root, 'main.ts')).size;
  check('no network in game/', network.length === 0, network.join(','));
  check('authored game+main <= 150KiB', authored <= 150 * 1024, `${authored} bytes`);
  check('owner claim file', JSON.parse(readFileSync(join(root, '.makefun/owner.json'), 'utf8')).wallet ===
    '3kXZyGroxvd7bsHbJRJK9bUb4YxmC4NPGdH4GxEjThkf');
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
