// test-ml.mjs — ML Lab WASM ABI tests. Run from repo root:
//   node wasm-snake/tests-node/test-ml.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
const dec = new TextDecoder();

const EXPORTS = [
  'ml_in_ptr', 'ml_text_ptr', 'ml_out_ptr', 'ml_out_len', 'ml_grid_ptr', 'ml_grid_w', 'ml_grid_h',
  'ml_lin_init', 'ml_lin_manual', 'ml_lin_step',
  'ml_cls_init', 'ml_cls_log_step', 'ml_cls_knn', 'ml_cls_tree',
  'ml_km_init', 'ml_km_step', 'ml_km_elbow',
  'ml_poly_fit',
  'ml_nn_init', 'ml_nn_train',
  'ml_nb_train', 'ml_nb_predict',
  'ml_anom_new', 'ml_anom_eval',
  'ml_choose',
];
for (const f of EXPORTS) assert.ok(f in e, `missing export ${f}`);

function putFloats(vals) {
  const f = new Float32Array(e.memory.buffer, e.ml_in_ptr(), vals.length);
  f.set(vals);
}
function readJson() {
  const n = e.ml_out_len() >>> 0;
  assert.ok(n > 0 && n < 128 * 1024, 'json length sane: ' + n);
  return JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.ml_out_ptr(), n)));
}
function grid() {
  const w = e.ml_grid_w(), h = e.ml_grid_h();
  assert.equal(w, 120);
  assert.equal(h, 90);
  return new Float32Array(e.memory.buffer, e.ml_grid_ptr(), w * h);
}
function putText(s) {
  const b = new TextEncoder().encode(s);
  new Uint8Array(e.memory.buffer, e.ml_text_ptr(), b.length).set(b);
  return b.length;
}
const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

// ---------- 1. Linear regression ----------
{
  const xs = [], ys = [];
  for (let i = 0; i < 40; i++) {
    const x = i / 39;
    xs.push(x, 0.8 * x + 0.1);
    ys.push(0.8 * x + 0.1);
  }
  e.ml_lin_init(40);
  putFloats(xs);
  e.ml_lin_init(40);
  let r = readJson();
  assert.equal(r.n, 40);
  close(r.optW, 0.8, 1e-4);
  close(r.optB, 0.1, 1e-4);
  assert.ok(r.optMse < 1e-8, 'exact line mse');
  r = JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.ml_out_ptr(), e.ml_out_len())));
  assert.ok(r.mse > 0, 'start params not optimal');

  e.ml_lin_manual(0, 0);
  r = readJson();
  assert.equal(r.w, 0);
  assert.equal(r.b, 0);

  r = readJson(); // still from manual; step now
  e.ml_lin_step(500, 0.5);
  r = readJson();
  assert.ok(r.mse < 0.02, 'GD reduces mse: ' + r.mse);
  e.ml_lin_step(4500, 0.5);
  r = readJson();
  close(r.w, 0.8, 1e-2);
  close(r.b, 0.1, 1e-2);
  assert.ok(r.mse < 1e-4, 'GD converges: ' + r.mse);
  assert.ok(r.r2 > 0.999, 'r2: ' + r.r2);
  assert.equal(r.diverged, false);
  assert.equal(r.steps, 5000);

  // Divergence with an absurd learning rate.
  e.ml_lin_manual(0, 0);
  e.ml_lin_step(5000, 10);
  r = readJson();
  assert.equal(r.diverged, true, 'lr=10 diverges');
}

// ---------- 2. Classification ----------
const cls = [];
{
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 24; i++) {
    cls.push(0.26 + 0.22 * rnd(), 0.30 + 0.22 * rnd(), 0);
    cls.push(0.68 + 0.22 * rnd(), 0.62 + 0.22 * rnd(), 1);
  }
  putFloats(cls);
  e.ml_cls_init(48);
  const r0 = readJson();
  assert.equal(r0.n, 48);
  assert.equal(r0.n0, 24);
  assert.equal(r0.n1, 24);

  e.ml_cls_log_step(800, 4, 0.0001);
  const rl = readJson();
  assert.equal(rl.algo, 'logistic');
  assert.ok(rl.acc > 0.95, 'logistic acc ' + rl.acc);
  assert.ok(rl.loss < 0.15, 'logistic loss ' + rl.loss);
  assert.equal(rl.tp + rl.fp + rl.tn + rl.fn, 48);
  let g = grid();
  let lo = 0, hi = 0;
  for (let i = 0; i < g.length; i++) { assert.ok(g[i] >= 0 && g[i] <= 1); if (g[i] < 0.5) lo++; else hi++; }
  assert.ok(lo > 500 && hi > 500, 'logistic grid has both classes');

  const rk = (e.ml_cls_knn(5), readJson());
  assert.equal(rk.algo, 'knn');
  assert.equal(rk.k, 5);
  assert.ok(rk.acc > 0.95, 'knn loo acc ' + rk.acc);
  assert.equal(rk.tp + rk.fp + rk.tn + rk.fn, 48);
  g = grid();
  assert.ok(g.some(v => v === 0) && g.some(v => v === 1), 'knn grid votes');

  const rt = (e.ml_cls_tree(4, 2), readJson());
  assert.equal(rt.algo, 'tree');
  assert.ok(rt.acc > 0.95, 'tree acc ' + rt.acc);
  assert.ok(rt.depth >= 1 && rt.leaves >= 2 && rt.nodes === rt.leaves * 2 - 1, 'tree shape');
  assert.equal(rt.rootLeaf, false);
  assert.ok(rt.rootFeature === 0 || rt.rootFeature === 1);
  g = grid();
  assert.ok(g.some(v => v === 0) && g.some(v => v === 1), 'tree grid probs');
}

// Non-linear strip: a single tree separates it, logistic regression cannot.
{
  const q = [];
  let seed = 424242;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 24; i++) {
    q.push(0.42 + 0.16 * rnd(), 0.12 + 0.76 * rnd(), 1);
    const side = i % 2 ? 0.08 + 0.2 * rnd() : 0.72 + 0.2 * rnd();
    q.push(side, 0.12 + 0.76 * rnd(), 0);
  }
  putFloats(q);
  e.ml_cls_init(48);
  readJson();
  e.ml_cls_log_step(600, 4, 0.0001);
  const rl = readJson();
  assert.ok(rl.acc < 0.85, 'logistic struggles on a strip: ' + rl.acc);
  e.ml_cls_tree(4, 2);
  const rt = readJson();
  assert.ok(rt.acc > 0.94, 'tree solves the strip: ' + rt.acc + ' depth ' + rt.depth);
  assert.ok(rt.depth >= 2);
}

// ---------- 3. k-Means + elbow ----------
{
  const pts = [];
  let seed = 987654321;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 60; i++) {
    pts.push(0.25 + 0.07 * (rnd() + rnd() - 1), 0.3 + 0.07 * (rnd() + rnd() - 1));
    pts.push(0.72 + 0.07 * (rnd() + rnd() - 1), 0.68 + 0.07 * (rnd() + rnd() - 1));
    pts.push(0.42 + 0.05 * (rnd() + rnd() - 1), 0.78 + 0.05 * (rnd() + rnd() - 1));
  }
  putFloats(pts);
  e.ml_km_init(180, 3, 42);
  let r = readJson();
  assert.equal(r.k, 3);
  assert.equal(r.iter, 0);
  assert.equal(r.centroids.length, 3);
  assert.equal(r.assign.length, 180);
  assert.equal(r.counts.reduce((a, b) => a + b, 0), 180);
  const first = r.inertia;
  let iters = 0;
  do {
    e.ml_km_step();
    r = readJson();
    iters++;
  } while (r.changed && iters < 40);
  assert.equal(r.changed, false, 'kmeans converged');
  assert.ok(r.inertia <= first, 'inertia decreased');
  assert.ok(r.inertia < 0.45, 'tight inertia: ' + r.inertia);

  e.ml_km_elbow(6, 7);
  const el = readJson();
  assert.equal(el.kmax, 6);
  assert.equal(el.inertias.length, 6);
  for (const v of el.inertias) assert.ok(Number.isFinite(v) && v >= 0);
  assert.ok(el.inertias[0] > el.inertias[2], 'elbow drops');
  assert.ok(Math.abs(el.inertias[5] - el.inertias[0]) > 1e-6);
  // State intact after elbow.
  const rAfter = (e.ml_km_step(), readJson());
  assert.equal(rAfter.k, 3);
}

// ---------- 4. Polynomial ridge ----------
{
  const train = [], test = [];
  for (let i = 0; i < 18; i++) {
    const x = -1 + 2 * i / 17;
    train.push(x, Math.sin(1.6 * x) + 0.12 * Math.cos(i * 2.3));
  }
  for (let i = 0; i < 60; i++) {
    const x = -1 + 2 * i / 59;
    test.push(x, Math.sin(1.6 * x));
  }
  putFloats(train.concat(test));
  e.ml_poly_fit(18, 60, 3, 0.0001);
  const r3 = readJson();
  assert.equal(r3.degree, 3);
  assert.equal(r3.coef.length, 4);
  assert.equal(r3.nTrain, 18);
  assert.equal(r3.nTest, 60);
  assert.ok(r3.trainMse < 0.08 && r3.testMse < 0.08, `deg3 mse ${r3.trainMse}/${r3.testMse}`);

  putFloats(train.concat(test));
  e.ml_poly_fit(18, 60, 9, 0.0001);
  const r9 = readJson();
  assert.equal(r9.coef.length, 10);
  assert.ok(r9.trainMse < r3.trainMse, 'deg9 fits train better');
  assert.ok(r9.testMse > r3.testMse * 2, `deg9 overfits: ${r9.testMse} vs ${r3.testMse}`);

  putFloats(train.concat(test));
  e.ml_poly_fit(18, 60, 9, 0.01);
  const r9r = readJson();
  assert.ok(r9r.testMse < r9.testMse, 'ridge tames degree 9');
  assert.ok(r9r.trainMse > r9.trainMse, 'ridge raises train mse');
}

// ---------- 5. Neural network (2 -> 4 -> 1, Adam) ----------
{
  const xor = [];
  for (const [cx, cy, l] of [[0.2, 0.2, 0], [0.8, 0.8, 0], [0.2, 0.8, 1], [0.8, 0.2, 1]]) {
    for (let i = 0; i < 6; i++) xor.push(cx + (i % 3 - 1) * 0.05, cy + (Math.floor(i / 3) - 0.5) * 0.06, l);
  }
  putFloats(xor);
  e.ml_nn_init(24, 4, 0.08, 0, 7);
  let r = readJson();
  assert.equal(r.hidden, 4);
  assert.equal(r.act, 0);
  assert.equal(r.optimizer, 'adam');
  assert.equal(r.w1.length, 8);
  assert.equal(r.b1.length, 4);
  assert.equal(r.w2.length, 4);
  const loss0 = r.loss;
  let trained = 0;
  while (r.acc < 0.99 && trained < 1200) {
    e.ml_nn_train(200);
    r = readJson();
    trained += 200;
  }
  assert.ok(r.epoch === trained, 'epoch accounting');
  assert.ok(r.acc >= 0.99, `XOR acc ${r.acc} after ${trained} epochs`);
  assert.ok(r.loss < 0.08, `XOR loss ${r.loss} (start ${loss0})`);
  assert.ok(r.loss < loss0, 'loss went down');
  const g = grid();
  assert.ok(g.some(v => v < 0.25) && g.some(v => v > 0.75), 'MLP grid separates classes');

  // ReLU smoke test + hidden clamp.
  putFloats(xor);
  e.ml_nn_init(24, 12, 0.05, 1, 3);
  r = readJson();
  assert.equal(r.hidden, 8);
  assert.equal(r.act, 1);
  e.ml_nn_train(150);
  r = readJson();
  assert.ok(r.epoch === 150 && Number.isFinite(r.loss) && r.acc >= 0.5);
}

// ---------- 6. Naive Bayes ----------
{
  const corpus = [
    '0\tproject meeting tomorrow at ten in the lab',
    '0\tplease review the design document before class',
    '0\tlunch with the team after the seminar',
    '0\tare you free for a quick call this evening',
    '0\tthe lecture notes are uploaded to the portal',
    '1\twin a free lottery prize claim cash now',
    '1\turgent winner claim your free bonus cash today',
    '1\tcongratulations you won a free lottery ticket',
    '1\tclaim cash prize now limited offer',
    '1\tfree entry win big cash rewards',
  ].join('\n');
  const len = putText(corpus);
  e.ml_nb_train(len);
  let r = readJson();
  assert.equal(r.hamDocs, 5);
  assert.equal(r.spamDocs, 5);
  assert.ok(r.vocab > 25);
  assert.ok(r.topSpam.length > 0 && r.topSpam[0].w);
  assert.ok(r.topSpam[0].s > 0.5, 'top spam word log odds');
  assert.ok(r.topHam[0].s < -0.5, 'top ham word log odds');

  let l = putText('Win a FREE lottery prize now!');
  e.ml_nb_predict(l);
  r = readJson();
  assert.equal(r.label, 1);
  assert.ok(r.pSpam > 0.9, 'spam p ' + r.pSpam);
  assert.ok(r.known >= 4);
  assert.ok(r.tokens.length >= 3);
  assert.ok(r.tokens[0].weight > 0, 'spam token contribution positive');

  l = putText('Project meeting tomorrow: please review the design document.');
  e.ml_nb_predict(l);
  r = readJson();
  assert.equal(r.label, 0);
  assert.ok(r.pSpam < 0.1, 'ham p ' + r.pSpam);
  assert.ok(r.tokens[0].weight < 0, 'ham token contribution negative');

  l = putText('zzzzunknownword qwertyuiop');
  e.ml_nb_predict(l);
  r = readJson();
  assert.equal(r.unknown, 2);
  assert.ok(Math.abs(r.pSpam - 0.5) < 0.01, 'no known tokens -> prior 0.5: ' + r.pSpam);
  assert.equal(r.tokens.length, 0);

  // Empty query does not crash.
  putText('');
  e.ml_nb_predict(0);
  r = readJson();
  assert.equal(r.tokenCount, 0);
}

// ---------- 7. Anomaly / fraud detection ----------
{
  e.ml_anom_new(2026, 140);
  const d = readJson();
  assert.equal(d.n, 140);
  assert.equal(d.tx.length, 140);
  assert.equal(d.fraudTotal + d.legitTotal, 140);
  assert.ok(d.fraudTotal >= 20 && d.fraudTotal <= 60, 'fraud total ' + d.fraudTotal);
  for (const t of d.tx) assert.equal(t.length, 4);

  e.ml_anom_eval(0);
  const all = readJson();
  assert.equal(all.flagged, 140);
  assert.equal(all.recall, 1);
  close(all.precision, all.tp / 140, 1e-5);
  close(all.f1, 2 * all.precision * all.recall / (all.precision + all.recall));

  e.ml_anom_eval(1.2);
  const lo = readJson();
  e.ml_anom_eval(3.0);
  const hi = readJson();
  assert.ok(lo.recall >= hi.recall, 'lower threshold never lowers recall');
  assert.ok(lo.flagged >= hi.flagged, 'lower threshold flags more');
  assert.ok(lo.fp >= hi.fp, 'lower threshold more false positives');
  assert.ok(lo.tp >= hi.tp);
  assert.ok(lo.fn <= hi.fn);
  assert.ok(hi.precision >= lo.precision, 'higher threshold precision >=');
  assert.ok(lo.f1 > 0.5, 'mid threshold useful f1: ' + JSON.stringify(lo));

  e.ml_anom_eval(10);
  const none = readJson();
  assert.equal(none.flagged, 0);
  assert.equal(none.recall, 0);
  assert.equal(none.precision, 0);
  assert.equal(none.f1, 0);
}

// ---------- 8. Algorithm chooser ----------
{
  const top = (...args) => {
    e.ml_choose(...args);
    const r = readJson();
    assert.equal(r.rank.length, 21);
    const ids = r.rank.map(x => x.id).sort((a, b) => a - b);
    assert.deepEqual(ids, Array.from({ length: 21 }, (_, i) => i));
    for (let i = 1; i < r.rank.length; i++) assert.ok(r.rank[i - 1].s >= r.rank[i].s, 'sorted desc');
    return r.rank[0].id;
  };
  assert.equal(top(0, 2, 0, 1, 2, 0, 0), 0, 'house price -> linear regression');
  assert.equal(top(1, 2, 2, 2, 0, 0, 1), 15, 'image classification -> CNN');
  assert.equal(top(4, 2, 1, 2, 0, 0, 1), 17, 'text at scale -> transformer');
  assert.ok([18, 19].includes(top(6, 0, 0, 1, 0, 0, 1)), 'control -> RL');
  assert.equal(top(2, 0, 0, 1, 0, 0, 0), 9, 'segmentation -> k-means');
  assert.equal(top(5, 0, 0, 2, 0, 0, 0), 20, 'recommendation -> collaborative filtering');
  assert.equal(top(3, 0, 0, 1, 2, 0, 0), 12, 'explainable compression -> PCA');
  assert.equal(top(1, 1, 1, 0, 2, 0, 1), 8, 'small explainable text -> naive bayes');
}

console.log('ML ABI tests passed ✓');
