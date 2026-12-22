// test-xp.mjs — run from repo root: node wasm-snake/tests-node/test-xp.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// The XP block moved from inline index.html into app.js during the 2.0 redesign.
const main = readFileSync('docs/assets/js/app.js', 'utf8');
const a = main.indexOf('const XP_LEVELS');
const b = main.indexOf('let xpTotal');
assert.ok(a >= 0 && b > a, 'XP block not found');
const { levelForXp } = new Function(main.slice(a, b) + '; return { levelForXp };')();
assert.equal(levelForXp(0).name, 'Lv.1 Sprout 🌱');
assert.equal(levelForXp(0).pct, 0);
assert.equal(levelForXp(49).name, 'Lv.1 Sprout 🌱');
assert.ok(Math.abs(levelForXp(49).pct - 98) < 0.01);
assert.equal(levelForXp(50).name, 'Lv.2 Explorer 🧭');
assert.equal(levelForXp(139).name, 'Lv.2 Explorer 🧭');
assert.equal(levelForXp(140).name, 'Lv.3 Builder 🛠️');
assert.equal(levelForXp(230).name, 'Lv.4 Systems Thinker ⚙️');
assert.equal(levelForXp(320).name, 'Lv.5 Rustacean 🦀');
assert.equal(levelForXp(320).pct, 100);
assert.equal(levelForXp(320).next, null);
assert.equal(levelForXp(9999).pct, 100);
console.log('PASS XP levels: thresholds 0/50/140/230/320, pct math, max level');
