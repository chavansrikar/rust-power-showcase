// test-crab2.mjs — run from repo root: node wasm-snake/tests-node/test-crab2.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// The studio walk code moved from inline index.html into app.js during the 2.0 redesign.
const main = readFileSync('docs/assets/js/app.js', 'utf8');
const a = main.indexOf('const CRAB_WALK_A');
const b = main.indexOf('function renderBanner');
assert.ok(a >= 0 && b > a, 'walk block not found');
const slice = main.slice(a, b);

function makeRender(tick, cols, jumpUntil = 0) {
  const stageCols = () => cols;
  const factory = new Function('stageCols', 'studioTick', 'jumpUntil', slice + '; return renderWalk;');
  return factory(stageCols, tick, jumpUntil);
}

let frameA = makeRender(0, 90)();
let frameB = makeRender(2, 90)(); // phaseTick 1 (gait flips every 2 ticks)
assert.ok(frameA !== frameB, 'walk frames should differ (legs/claws phase)');
assert.ok(frameA.includes('( o )'), 'eyes missing');
const blink = makeRender(46, 90)();
assert.ok(blink.includes('--'), 'blink frame missing');
assert.ok(!blink.includes('(o)'), 'blink should replace both eyes');
const hop = makeRender(4, 90, Date.now() + 350)(); // mid-hop: progress 0.5
assert.ok(hop.includes('...') || hop.includes('..'), 'hop shadow missing');
for (const l of [...frameA.split('\n'), ...frameB.split('\n'), ...hop.split('\n')]) {
  assert.ok(l.length <= 90, `overflow ${l.length}`);
}
const narrow = makeRender(10, 30)();
for (const l of narrow.split('\n')) assert.ok(l.length <= 30, `narrow overflow ${l.length}`);
console.log('PASS walk cycle: phases differ, blink, hop shadow, no overflow at 90/30 cols');
console.log('\n--- frame A (tick 0, cols 90) ---\n' + frameA);
console.log('\n--- frame B (tick 1) ---\n' + frameB);
