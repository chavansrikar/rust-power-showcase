//! Machine Learning Lab engines — real algorithms written in Rust, compiled to
//! WebAssembly, driven by the ML Lab UI (`docs/assets/js/ml-lab.js`).
//!
//! Zero external crates: only the standard library is used. Every algorithm has
//! a pure core function (unit-tested natively) plus a thin `extern "C"` wrapper
//! that reads JS inputs from `ML_IN` / `ML_TEXT` and publishes JSON to `ML_OUT`.
//!
//! ABI overview (all pointers are byte offsets into wasm linear memory):
//!   ml_in_ptr()    -> f32 buffer (8192 floats) for points / params
//!   ml_text_ptr()  -> u8 buffer (64 KiB) for text (Naive Bayes)
//!   ml_out_ptr()/ml_out_len() -> JSON result of the last call (read immediately)
//!   ml_grid_ptr()  -> f32 buffer, 120 x 90 row-major probability / vote grid
//!
//! Coordinates are normalised to [0, 1] x [0, 1] (screen-like y: 0 = top) for
//! classification / clustering / neural nets. Polynomial regression uses
//! x in [-1, 1] and fits in a Chebyshev basis for numerical stability.

#![allow(static_mut_refs)]

use std::collections::HashMap;
use std::fmt::Write as _;

pub const ML_GW: usize = 120;
pub const ML_GH: usize = 90;
pub const ML_GRID_LEN: usize = ML_GW * ML_GH;
const IN_CAP: usize = 8192;
const OUT_CAP: usize = 128 * 1024;
const TEXT_CAP: usize = 64 * 1024;
const MAX_PTS: usize = 1600;
const MAX_H: usize = 8;

static mut ML_IN: [f32; IN_CAP] = [0.0; IN_CAP];
static mut ML_OUT: [u8; OUT_CAP] = [0; OUT_CAP];
static mut ML_OUT_LEN: usize = 0;
static mut ML_GRID: [f32; ML_GRID_LEN] = [0.0; ML_GRID_LEN];
static mut ML_TEXT: [u8; TEXT_CAP] = [0; TEXT_CAP];

// ---------------------------------------------------------------------------
// Buffers + tiny JSON helpers
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn ml_in_ptr() -> *mut f32 {
    unsafe { ML_IN.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ml_text_ptr() -> *mut u8 {
    unsafe { ML_TEXT.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ml_out_ptr() -> *const u8 {
    unsafe { ML_OUT.as_ptr() }
}

#[no_mangle]
pub extern "C" fn ml_out_len() -> u32 {
    unsafe { ML_OUT_LEN as u32 }
}

#[no_mangle]
pub extern "C" fn ml_grid_ptr() -> *const f32 {
    unsafe { ML_GRID.as_ptr() }
}

#[no_mangle]
pub extern "C" fn ml_grid_w() -> u32 {
    ML_GW as u32
}

#[no_mangle]
pub extern "C" fn ml_grid_h() -> u32 {
    ML_GH as u32
}

fn publish(json: &str) -> u32 {
    let bytes = json.as_bytes();
    let n = bytes.len().min(OUT_CAP);
    unsafe {
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), ML_OUT.as_mut_ptr(), n);
        ML_OUT_LEN = n;
    }
    n as u32
}

fn clean(v: f64) -> f64 {
    if v.is_finite() {
        v
    } else {
        0.0
    }
}

/// Compact JSON number: trims trailing zeros, never emits NaN/inf.
fn num(v: f64) -> String {
    let v = clean(v);
    if v == 0.0 {
        return "0".to_string();
    }
    let s = format!("{:.6}", v);
    let s = s.trim_end_matches('0').trim_end_matches('.').to_string();
    if s == "-0" || s.is_empty() {
        "0".to_string()
    } else {
        s
    }
}

fn json_bool(b: bool) -> &'static str {
    if b {
        "true"
    } else {
        "false"
    }
}

fn json_f64_arr(xs: &[f64]) -> String {
    let mut out = String::from("[");
    for (i, &x) in xs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&num(x));
    }
    out.push(']');
    out
}

fn json_f32_arr(xs: &[f32]) -> String {
    let mut out = String::from("[");
    for (i, &x) in xs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&num(x as f64));
    }
    out.push(']');
    out
}

fn json_u32_arr(xs: &[u32]) -> String {
    let mut out = String::from("[");
    for (i, &x) in xs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{}", x);
    }
    out.push(']');
    out
}

fn sigmoid(z: f64) -> f64 {
    if z >= 0.0 {
        1.0 / (1.0 + (-z).exp())
    } else {
        let e = z.exp();
        e / (1.0 + e)
    }
}

fn read_in(n: usize) -> &'static [f32] {
    let n = n.min(IN_CAP);
    unsafe { std::slice::from_raw_parts(ML_IN.as_ptr(), n) }
}

fn grid_fill<F: Fn(f64, f64) -> f64>(f: F) {
    let mut g = [0.0f32; ML_GRID_LEN];
    for gy in 0..ML_GH {
        let y = (gy as f64 + 0.5) / ML_GH as f64;
        for gx in 0..ML_GW {
            let x = (gx as f64 + 0.5) / ML_GW as f64;
            g[gy * ML_GW + gx] = clean(f(x, y)) as f32;
        }
    }
    unsafe {
        ML_GRID.copy_from_slice(&g);
    }
}

/// Small deterministic PRNG (SplitMix64-style LCG) for reproducible demos.
struct Rng(u64);

impl Rng {
    fn new(seed: u32) -> Self {
        Rng((seed as u64)
            .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            .wrapping_add(1))
    }
    fn next_u64(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        self.0 ^ (self.0 >> 31)
    }
    fn f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}

// ---------------------------------------------------------------------------
// 1. Linear regression — closed-form optimum + batch gradient descent
// ---------------------------------------------------------------------------

#[derive(Clone)]
struct LinState {
    pts: Vec<(f64, f64)>,
    w: f64,
    b: f64,
    steps: u32,
    diverged: bool,
}

static mut LIN: Option<LinState> = None;

fn lin_mse(pts: &[(f64, f64)], w: f64, b: f64) -> f64 {
    if pts.is_empty() {
        return 0.0;
    }
    pts.iter()
        .map(|&(x, y)| {
            let e = w * x + b - y;
            e * e
        })
        .sum::<f64>()
        / pts.len() as f64
}

fn lin_r2(pts: &[(f64, f64)], w: f64, b: f64) -> f64 {
    if pts.is_empty() {
        return 0.0;
    }
    let mean_y = pts.iter().map(|p| p.1).sum::<f64>() / pts.len() as f64;
    let sst: f64 = pts.iter().map(|p| (p.1 - mean_y).powi(2)).sum();
    if sst <= 1e-12 {
        return if lin_mse(pts, w, b) <= 1e-12 {
            1.0
        } else {
            0.0
        };
    }
    let sse = lin_mse(pts, w, b) * pts.len() as f64;
    1.0 - sse / sst
}

fn lin_ols(pts: &[(f64, f64)]) -> (f64, f64) {
    let n = pts.len() as f64;
    if pts.is_empty() {
        return (0.0, 0.0);
    }
    let mx = pts.iter().map(|p| p.0).sum::<f64>() / n;
    let my = pts.iter().map(|p| p.1).sum::<f64>() / n;
    let cov: f64 = pts.iter().map(|p| (p.0 - mx) * (p.1 - my)).sum();
    let var: f64 = pts.iter().map(|p| (p.0 - mx).powi(2)).sum();
    if var.abs() < 1e-12 {
        return (0.0, my);
    }
    let w = cov / var;
    (w, my - w * mx)
}

fn lin_json(l: &LinState) -> String {
    let (ow, ob) = lin_ols(&l.pts);
    let mut s = String::new();
    let _ = write!(
        s,
        "{{\"n\":{},\"w\":{},\"b\":{},\"mse\":{},\"r2\":{},\"optW\":{},\"optB\":{},\"optMse\":{},\"steps\":{},\"diverged\":{}}}",
        l.pts.len(),
        num(l.w),
        num(l.b),
        num(lin_mse(&l.pts, l.w, l.b)),
        num(lin_r2(&l.pts, l.w, l.b)),
        num(ow),
        num(ob),
        num(lin_mse(&l.pts, ow, ob)),
        l.steps,
        json_bool(l.diverged)
    );
    s
}

#[no_mangle]
pub extern "C" fn ml_lin_init(n: u32) -> u32 {
    let n = (n as usize).clamp(2, MAX_PTS);
    let raw = read_in(n * 2);
    let mut pts = Vec::with_capacity(n);
    for i in 0..n {
        let x = clean(raw[i * 2] as f64);
        let y = clean(raw[i * 2 + 1] as f64);
        pts.push((x.clamp(-2.0, 2.0), y.clamp(-2.0, 2.0)));
    }
    let st = LinState {
        pts,
        w: 0.0,
        b: 0.0,
        steps: 0,
        diverged: false,
    };
    let json = lin_json(&st);
    unsafe {
        LIN = Some(st);
    }
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_lin_manual(w: f32, b: f32) -> u32 {
    let json = unsafe {
        match LIN.as_mut() {
            Some(l) => {
                l.w = clean(w as f64).clamp(-100.0, 100.0);
                l.b = clean(b as f64).clamp(-100.0, 100.0);
                l.diverged = false;
                lin_json(l)
            }
            None => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_lin_step(steps: u32, lr: f32) -> u32 {
    let steps = steps.clamp(1, 5000);
    let lr = clean(lr as f64).clamp(0.0, 10.0);
    let json = unsafe {
        match LIN.as_mut() {
            Some(l) => {
                if !l.diverged && l.pts.len() >= 2 {
                    let n = l.pts.len() as f64;
                    for _ in 0..steps {
                        let mut gw = 0.0;
                        let mut gb = 0.0;
                        for &(x, y) in &l.pts {
                            let e = l.w * x + l.b - y;
                            gw += e * x;
                            gb += e;
                        }
                        l.w -= lr * 2.0 * gw / n;
                        l.b -= lr * 2.0 * gb / n;
                        l.steps += 1;
                        if !l.w.is_finite()
                            || !l.b.is_finite()
                            || l.w.abs() > 1e6
                            || l.b.abs() > 1e6
                        {
                            l.diverged = true;
                            break;
                        }
                    }
                }
                lin_json(l)
            }
            None => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

// ---------------------------------------------------------------------------
// 2. Classification — logistic regression, k-NN and a CART decision tree
// ---------------------------------------------------------------------------

#[derive(Clone)]
struct ClsState {
    pts: Vec<(f64, f64, u8)>,
    w1: f64,
    w2: f64,
    b: f64,
    log_steps: u32,
}

static mut CLS: Option<ClsState> = None;

#[derive(Clone)]
struct TNode {
    leaf: bool,
    feature: u8,
    thr: f64,
    left: i32,
    right: i32,
    prob: f64,
    pos: u32,
    total: u32,
}

#[derive(Clone, Copy, Default)]
struct Conf {
    tp: u32,
    fp: u32,
    tn: u32,
    fn_: u32,
}

impl Conf {
    fn n(&self) -> u32 {
        self.tp + self.fp + self.tn + self.fn_
    }
    fn acc(&self) -> f64 {
        if self.n() == 0 {
            0.0
        } else {
            (self.tp + self.tn) as f64 / self.n() as f64
        }
    }
    fn fields(&self) -> String {
        format!(
            "\"tp\":{},\"fp\":{},\"tn\":{},\"fn\":{},\"acc\":{}",
            self.tp,
            self.fp,
            self.tn,
            self.fn_,
            num(self.acc())
        )
    }
}

fn cls_confusion<F: Fn(f64, f64) -> u8>(pts: &[(f64, f64, u8)], f: F) -> Conf {
    let mut c = Conf::default();
    for &(x, y, label) in pts {
        let pred = f(x, y);
        match (label, pred) {
            (1, 1) => c.tp += 1,
            (0, 1) => c.fp += 1,
            (0, 0) => c.tn += 1,
            _ => c.fn_ += 1,
        }
    }
    c
}

#[no_mangle]
pub extern "C" fn ml_cls_init(n: u32) -> u32 {
    let n = (n as usize).clamp(1, 800);
    let raw = read_in(n * 3);
    let mut pts = Vec::with_capacity(n);
    for i in 0..n {
        let x = clean(raw[i * 3] as f64).clamp(0.0, 1.0);
        let y = clean(raw[i * 3 + 1] as f64).clamp(0.0, 1.0);
        let label = if raw[i * 3 + 2] >= 0.5 { 1 } else { 0 };
        pts.push((x, y, label));
    }
    let n0 = pts.iter().filter(|p| p.2 == 0).count();
    let n1 = pts.len() - n0;
    unsafe {
        CLS = Some(ClsState {
            pts,
            w1: 0.0,
            w2: 0.0,
            b: 0.0,
            log_steps: 0,
        });
    }
    publish(&format!("{{\"n\":{},\"n0\":{},\"n1\":{}}}", n, n0, n1))
}

#[no_mangle]
pub extern "C" fn ml_cls_log_step(steps: u32, lr: f32, l2: f32) -> u32 {
    let steps = steps.clamp(1, 5000);
    let lr = clean(lr as f64).clamp(0.0, 50.0);
    let l2 = clean(l2 as f64).clamp(0.0, 1.0);
    let json = unsafe {
        match CLS.as_mut() {
            Some(c) if !c.pts.is_empty() => {
                let n = c.pts.len() as f64;
                for _ in 0..steps {
                    let mut gw1 = 0.0;
                    let mut gw2 = 0.0;
                    let mut gb = 0.0;
                    for &(x, y, label) in &c.pts {
                        let p = sigmoid(c.w1 * x + c.w2 * y + c.b);
                        let g = p - label as f64;
                        gw1 += g * x;
                        gw2 += g * y;
                        gb += g;
                    }
                    c.w1 -= lr * (gw1 / n + l2 * c.w1);
                    c.w2 -= lr * (gw2 / n + l2 * c.w2);
                    c.b -= lr * (gb / n);
                    c.w1 = clean(c.w1).clamp(-60.0, 60.0);
                    c.w2 = clean(c.w2).clamp(-60.0, 60.0);
                    c.b = clean(c.b).clamp(-60.0, 60.0);
                    c.log_steps += 1;
                }
                let w1 = c.w1;
                let w2 = c.w2;
                let b = c.b;
                let pts = &c.pts;
                let loss = pts
                    .iter()
                    .map(|&(x, y, l)| {
                        let p = sigmoid(w1 * x + w2 * y + b).clamp(1e-9, 1.0 - 1e-9);
                        let t = l as f64;
                        -(t * p.ln() + (1.0 - t) * (1.0 - p).ln())
                    })
                    .sum::<f64>()
                    / n;
                let conf = cls_confusion(pts, |x, y| {
                    if sigmoid(w1 * x + w2 * y + b) >= 0.5 {
                        1
                    } else {
                        0
                    }
                });
                grid_fill(|x, y| sigmoid(w1 * x + w2 * y + b));
                format!(
                    "{{\"algo\":\"logistic\",\"n\":{},\"w1\":{},\"w2\":{},\"b\":{},\"loss\":{},\"steps\":{},{} }}",
                    pts.len(),
                    num(w1),
                    num(w2),
                    num(b),
                    num(loss),
                    c.log_steps,
                    conf.fields()
                )
                .replace(" }", "}")
            }
            _ => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

fn knn_vote(pts: &[(f64, f64, u8)], x: f64, y: f64, k: usize, skip: Option<usize>) -> (u32, u32) {
    let mut ds: Vec<(f64, u8)> = Vec::with_capacity(pts.len());
    for (i, &(px, py, label)) in pts.iter().enumerate() {
        if Some(i) == skip {
            continue;
        }
        let dx = px - x;
        let dy = py - y;
        ds.push((dx * dx + dy * dy, label));
    }
    let k = k.min(ds.len());
    if k == 0 {
        return (0, 0);
    }
    if k < ds.len() {
        ds.select_nth_unstable_by(k - 1, |a, b| a.0.total_cmp(&b.0));
    }
    let pos = ds[..k].iter().filter(|d| d.1 == 1).count() as u32;
    (pos, k as u32)
}

#[no_mangle]
pub extern "C" fn ml_cls_knn(k: u32) -> u32 {
    let json = unsafe {
        match CLS.as_ref() {
            Some(c) if !c.pts.is_empty() => {
                let n = c.pts.len();
                let k = (k as usize).clamp(1, 25).min(n);
                let mut loo = Conf::default();
                for (i, &(x, y, label)) in c.pts.iter().enumerate() {
                    let (pos, tot) = knn_vote(&c.pts, x, y, k, if n > 1 { Some(i) } else { None });
                    let pred = if tot > 0 && pos * 2 >= tot { 1 } else { 0 };
                    match (label, pred) {
                        (1, 1) => loo.tp += 1,
                        (0, 1) => loo.fp += 1,
                        (0, 0) => loo.tn += 1,
                        _ => loo.fn_ += 1,
                    }
                }
                let train = cls_confusion(&c.pts, |x, y| {
                    let (pos, tot) = knn_vote(&c.pts, x, y, k, None);
                    if tot > 0 && pos * 2 >= tot {
                        1
                    } else {
                        0
                    }
                });
                grid_fill(|x, y| {
                    let (pos, tot) = knn_vote(&c.pts, x, y, k, None);
                    if tot == 0 {
                        0.5
                    } else {
                        pos as f64 / tot as f64
                    }
                });
                format!(
                    "{{\"algo\":\"knn\",\"n\":{},\"k\":{},\"trainAcc\":{},\"loss\":0,{}}}",
                    n,
                    k,
                    num(train.acc()),
                    loo.fields()
                )
            }
            _ => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

fn gini(pos: u32, total: u32) -> f64 {
    if total == 0 {
        return 0.0;
    }
    let p = pos as f64 / total as f64;
    2.0 * p * (1.0 - p)
}

fn tree_build(
    idxs: &[usize],
    pts: &[(f64, f64, u8)],
    depth: u32,
    max_depth: u32,
    min_leaf: u32,
    nodes: &mut Vec<TNode>,
) -> usize {
    let total = idxs.len() as u32;
    let pos = idxs.iter().filter(|&&i| pts[i].2 == 1).count() as u32;
    let me = nodes.len();
    nodes.push(TNode {
        leaf: true,
        feature: 0,
        thr: 0.0,
        left: -1,
        right: -1,
        prob: if total == 0 {
            0.0
        } else {
            pos as f64 / total as f64
        },
        pos,
        total,
    });
    if depth >= max_depth || total < 2 || pos == 0 || pos == total || total < 2 * min_leaf {
        return me;
    }
    let parent_g = gini(pos, total);
    let mut best_gain = 1e-12;
    let mut best_feat = 0usize;
    let mut best_thr = 0.0f64;
    for feat in 0..2usize {
        let mut pairs: Vec<(f64, u8)> = idxs
            .iter()
            .map(|&i| {
                let p = pts[i];
                (if feat == 0 { p.0 } else { p.1 }, p.2)
            })
            .collect();
        pairs.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        let mut lpos = 0u32;
        let mut ltot = 0u32;
        for j in 0..pairs.len().saturating_sub(1) {
            if pairs[j].1 == 1 {
                lpos += 1;
            }
            ltot += 1;
            if pairs[j].0 == pairs[j + 1].0 {
                continue;
            }
            let rtot = total - ltot;
            if ltot < min_leaf || rtot < min_leaf {
                continue;
            }
            let rpos = pos - lpos;
            let thr = (pairs[j].0 + pairs[j + 1].0) * 0.5;
            let g_l = gini(lpos, ltot);
            let g_r = gini(rpos, rtot);
            let gain = parent_g - (ltot as f64 * g_l + rtot as f64 * g_r) / total as f64;
            if gain > best_gain {
                best_gain = gain;
                best_feat = feat;
                best_thr = thr;
            }
        }
    }
    if best_gain <= 1e-12 {
        return me;
    }
    let left_idxs: Vec<usize> = idxs
        .iter()
        .copied()
        .filter(|&i| {
            let p = pts[i];
            (if best_feat == 0 { p.0 } else { p.1 }) < best_thr
        })
        .collect();
    let right_idxs: Vec<usize> = idxs
        .iter()
        .copied()
        .filter(|&i| {
            let p = pts[i];
            (if best_feat == 0 { p.0 } else { p.1 }) >= best_thr
        })
        .collect();
    if left_idxs.is_empty() || right_idxs.is_empty() {
        return me;
    }
    let l = tree_build(&left_idxs, pts, depth + 1, max_depth, min_leaf, nodes);
    let r = tree_build(&right_idxs, pts, depth + 1, max_depth, min_leaf, nodes);
    nodes[me].leaf = false;
    nodes[me].feature = best_feat as u8;
    nodes[me].thr = best_thr;
    nodes[me].left = l as i32;
    nodes[me].right = r as i32;
    me
}

fn tree_predict(nodes: &[TNode], x: f64, y: f64) -> f64 {
    let mut i = 0usize;
    for _ in 0..64 {
        let n = &nodes[i];
        if n.leaf {
            return n.prob;
        }
        let v = if n.feature == 0 { x } else { y };
        i = if v < n.thr {
            n.left as usize
        } else {
            n.right as usize
        };
    }
    0.5
}

fn tree_stats(nodes: &[TNode], i: usize, depth: u32) -> (u32, u32) {
    // (max_depth_below, leaves)
    let n = &nodes[i];
    if n.leaf {
        (0, 1)
    } else {
        let (dl, ll) = tree_stats(nodes, n.left as usize, depth + 1);
        let (dr, lr) = tree_stats(nodes, n.right as usize, depth + 1);
        (1 + dl.max(dr), ll + lr)
    }
}

#[no_mangle]
pub extern "C" fn ml_cls_tree(max_depth: u32, min_leaf: u32) -> u32 {
    let max_depth = max_depth.clamp(1, 8);
    let min_leaf = min_leaf.clamp(1, 20);
    let json = unsafe {
        match CLS.as_ref() {
            Some(c) if !c.pts.is_empty() => {
                let idxs: Vec<usize> = (0..c.pts.len()).collect();
                let mut nodes: Vec<TNode> = Vec::new();
                tree_build(&idxs, &c.pts, 0, max_depth, min_leaf, &mut nodes);
                let (depth, leaves) = tree_stats(&nodes, 0, 0);
                let conf = cls_confusion(&c.pts, |x, y| {
                    if tree_predict(&nodes, x, y) >= 0.5 {
                        1
                    } else {
                        0
                    }
                });
                grid_fill(|x, y| tree_predict(&nodes, x, y));
                let root = &nodes[0];
                format!(
                    "{{\"algo\":\"tree\",\"n\":{},\"depth\":{},\"leaves\":{},\"nodes\":{},\"rootFeature\":{},\"rootThr\":{},\"rootLeaf\":{},\"loss\":0,{}}}",
                    c.pts.len(),
                    depth,
                    leaves,
                    nodes.len(),
                    root.feature,
                    num(root.thr),
                    json_bool(root.leaf),
                    conf.fields()
                )
            }
            _ => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

// ---------------------------------------------------------------------------
// 3. k-Means clustering (+ k-means++ init and elbow helper)
// ---------------------------------------------------------------------------

#[derive(Clone)]
struct KmState {
    pts: Vec<(f64, f64)>,
    cent: Vec<(f64, f64)>,
    assign: Vec<u8>,
    k: usize,
    iter: u32,
    inertia: f64,
    changed: bool,
}

static mut KM: Option<KmState> = None;

fn km_assign(pts: &[(f64, f64)], cent: &[(f64, f64)]) -> (Vec<u8>, f64) {
    let mut assign = Vec::with_capacity(pts.len());
    let mut inertia = 0.0;
    for &(x, y) in pts {
        let mut best = 0usize;
        let mut bd = f64::INFINITY;
        for (j, &(cx, cy)) in cent.iter().enumerate() {
            let d = (x - cx).powi(2) + (y - cy).powi(2);
            if d < bd {
                bd = d;
                best = j;
            }
        }
        assign.push(best as u8);
        inertia += bd;
    }
    (assign, inertia)
}

fn km_init(pts: &[(f64, f64)], k: usize, seed: u32) -> KmState {
    let n = pts.len();
    let k = k.clamp(1, 8).min(n.max(1));
    let mut rng = Rng::new(seed);
    let mut cent: Vec<(f64, f64)> = Vec::with_capacity(k);
    if n > 0 {
        let first = (rng.f64() * n as f64) as usize % n;
        cent.push(pts[first]);
        while cent.len() < k {
            let mut d2: Vec<f64> = pts
                .iter()
                .map(|&(x, y)| {
                    cent.iter()
                        .map(|&(cx, cy)| (x - cx).powi(2) + (y - cy).powi(2))
                        .fold(f64::INFINITY, f64::min)
                })
                .collect();
            let total: f64 = d2.iter().sum();
            if total <= 1e-12 {
                let pick = (rng.f64() * n as f64) as usize % n;
                cent.push(pts[pick]);
                continue;
            }
            let mut r = rng.f64() * total;
            let mut idx = n - 1;
            for (i, w) in d2.iter_mut().enumerate() {
                r -= *w;
                if r <= 0.0 {
                    idx = i;
                    break;
                }
            }
            cent.push(pts[idx]);
        }
    }
    let (assign, inertia) = km_assign(pts, &cent);
    KmState {
        pts: pts.to_vec(),
        cent,
        assign,
        k,
        iter: 0,
        inertia,
        changed: true,
    }
}

fn km_step(st: &mut KmState) {
    let n = st.pts.len();
    if n == 0 || st.cent.is_empty() {
        st.changed = false;
        return;
    }
    // Update centroids from current assignments.
    for j in 0..st.cent.len() {
        let mut sx = 0.0;
        let mut sy = 0.0;
        let mut cnt = 0u32;
        for (i, &(x, y)) in st.pts.iter().enumerate() {
            if st.assign[i] as usize == j {
                sx += x;
                sy += y;
                cnt += 1;
            }
        }
        if cnt > 0 {
            st.cent[j] = (sx / cnt as f64, sy / cnt as f64);
        } else {
            // Empty cluster: move to the point farthest from its current centroid.
            let mut far_i = 0usize;
            let mut far_d = -1.0;
            for (i, &(x, y)) in st.pts.iter().enumerate() {
                let c = st.cent[st.assign[i] as usize];
                let d = (x - c.0).powi(2) + (y - c.1).powi(2);
                if d > far_d {
                    far_d = d;
                    far_i = i;
                }
            }
            st.cent[j] = st.pts[far_i];
        }
    }
    let (assign, inertia) = km_assign(&st.pts, &st.cent);
    st.changed = assign != st.assign;
    st.assign = assign;
    st.inertia = inertia;
    st.iter += 1;
}

fn km_json(st: &KmState) -> String {
    let mut s = String::new();
    let mut counts = vec![0u32; st.k];
    for &a in &st.assign {
        if (a as usize) < st.k {
            counts[a as usize] += 1;
        }
    }
    let cents: Vec<String> = st
        .cent
        .iter()
        .map(|&(x, y)| format!("[{},{}]", num(x), num(y)))
        .collect();
    let assigns: Vec<String> = st.assign.iter().map(|a| a.to_string()).collect();
    let _ = write!(
        s,
        "{{\"k\":{},\"iter\":{},\"inertia\":{},\"changed\":{},\"centroids\":[{}],\"counts\":{},\"assign\":[{}]}}",
        st.k,
        st.iter,
        num(st.inertia),
        json_bool(st.changed),
        cents.join(","),
        json_u32_arr(&counts),
        assigns.join(",")
    );
    s
}

#[no_mangle]
pub extern "C" fn ml_km_init(n: u32, k: u32, seed: u32) -> u32 {
    let n = (n as usize).clamp(1, 1200);
    let raw = read_in(n * 2);
    let mut pts = Vec::with_capacity(n);
    for i in 0..n {
        let x = clean(raw[i * 2] as f64).clamp(0.0, 1.0);
        let y = clean(raw[i * 2 + 1] as f64).clamp(0.0, 1.0);
        pts.push((x, y));
    }
    let st = km_init(&pts, k as usize, seed);
    let json = km_json(&st);
    unsafe {
        KM = Some(st);
    }
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_km_step() -> u32 {
    let json = unsafe {
        match KM.as_mut() {
            Some(st) => {
                km_step(st);
                km_json(st)
            }
            None => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_km_elbow(kmax: u32, seed: u32) -> u32 {
    let kmax = kmax.clamp(1, 8);
    let mut inertias = Vec::with_capacity(kmax as usize);
    if let Some(st) = unsafe { KM.as_ref() } {
        for k in 1..=kmax as usize {
            let mut trial = km_init(&st.pts, k, seed.wrapping_add(k as u32 * 7919));
            for _ in 0..60 {
                km_step(&mut trial);
                if !trial.changed {
                    break;
                }
            }
            inertias.push(trial.inertia);
        }
    }
    publish(&format!(
        "{{\"kmax\":{},\"inertias\":{}}}",
        kmax,
        json_f64_arr(&inertias)
    ))
}

// ---------------------------------------------------------------------------
// 4. Polynomial regression in a Chebyshev basis with ridge (L2) regularisation
// ---------------------------------------------------------------------------

fn cheb_phi(x: f64, degree: usize) -> Vec<f64> {
    let mut phi = Vec::with_capacity(degree + 1);
    phi.push(1.0);
    if degree >= 1 {
        phi.push(x);
    }
    for k in 2..=degree {
        let t = 2.0 * x * phi[k - 1] - phi[k - 2];
        phi.push(t);
    }
    phi
}

fn cheb_eval(coef: &[f64], x: f64) -> f64 {
    let mut t0 = 1.0;
    let mut t1 = x;
    let mut sum = coef.first().copied().unwrap_or(0.0);
    if coef.len() > 1 {
        sum += coef[1] * t1;
    }
    for k in 2..coef.len() {
        let t = 2.0 * x * t1 - t0;
        sum += coef[k] * t;
        t0 = t1;
        t1 = t;
    }
    sum
}

fn solve_linear(mut a: Vec<Vec<f64>>, mut b: Vec<f64>) -> Option<Vec<f64>> {
    let n = b.len();
    for col in 0..n {
        let mut piv = col;
        let mut best = a[col][col].abs();
        for r in (col + 1)..n {
            if a[r][col].abs() > best {
                best = a[r][col].abs();
                piv = r;
            }
        }
        if best < 1e-14 {
            return None;
        }
        if piv != col {
            a.swap(piv, col);
            b.swap(piv, col);
        }
        let d = a[col][col];
        for r in (col + 1)..n {
            let f = a[r][col] / d;
            if f != 0.0 {
                for c in col..n {
                    a[r][c] -= f * a[col][c];
                }
                b[r] -= f * b[col];
            }
        }
    }
    let mut x = vec![0.0f64; n];
    for i in (0..n).rev() {
        let mut sum = b[i];
        for j in (i + 1)..n {
            sum -= a[i][j] * x[j];
        }
        x[i] = sum / a[i][i];
    }
    if x.iter().all(|v| v.is_finite()) {
        Some(x)
    } else {
        None
    }
}

fn poly_mse(pts: &[(f64, f64)], coef: &[f64]) -> f64 {
    if pts.is_empty() {
        return 0.0;
    }
    pts.iter()
        .map(|&(x, y)| (cheb_eval(coef, x) - y).powi(2))
        .sum::<f64>()
        / pts.len() as f64
}

fn poly_r2(pts: &[(f64, f64)], coef: &[f64]) -> f64 {
    if pts.is_empty() {
        return 0.0;
    }
    let my = pts.iter().map(|p| p.1).sum::<f64>() / pts.len() as f64;
    let sst: f64 = pts.iter().map(|p| (p.1 - my).powi(2)).sum();
    if sst <= 1e-12 {
        return if poly_mse(pts, coef) <= 1e-12 {
            1.0
        } else {
            0.0
        };
    }
    1.0 - poly_mse(pts, coef) * pts.len() as f64 / sst
}

fn poly_fit(
    train: &[(f64, f64)],
    test: &[(f64, f64)],
    degree: usize,
    lambda: f64,
) -> Result<(Vec<f64>, f64, f64, f64, f64), ()> {
    let m = degree + 1;
    let mut a = vec![vec![0.0f64; m]; m];
    let mut rhs = vec![0.0f64; m];
    for &(x, y) in train {
        let phi = cheb_phi(x, degree);
        for i in 0..m {
            rhs[i] += phi[i] * y;
            for j in 0..m {
                a[i][j] += phi[i] * phi[j];
            }
        }
    }
    // Ridge convention: minimise MSE + lambda * sum_{k>=1} c_k^2.
    // Multiplying the normal equations by n_train scales the penalty by n.
    let n_train = train.len() as f64;
    for i in 0..m {
        a[i][i] += 1e-10
            + if i >= 1 {
                lambda.max(0.0) * n_train
            } else {
                0.0
            };
    }
    let coef = solve_linear(a, rhs).ok_or(())?;
    let train_mse = poly_mse(train, &coef);
    let test_mse = poly_mse(test, &coef);
    Ok((
        coef.clone(),
        train_mse,
        test_mse,
        poly_r2(train, &coef),
        poly_r2(test, &coef),
    ))
}

#[no_mangle]
pub extern "C" fn ml_poly_fit(ntrain: u32, ntest: u32, degree: u32, lambda: f32) -> u32 {
    let ntrain = (ntrain as usize).clamp(2, 800);
    let ntest = (ntest as usize).min(800).min((IN_CAP - ntrain * 2) / 2);
    let degree = (degree as usize).clamp(1, 9);
    let lambda = clean(lambda as f64).clamp(0.0, 100.0);
    let raw = read_in((ntrain + ntest) * 2);
    let mut train = Vec::with_capacity(ntrain);
    let mut test = Vec::with_capacity(ntest);
    for i in 0..ntrain {
        train.push((
            clean(raw[i * 2] as f64).clamp(-1.2, 1.2),
            clean(raw[i * 2 + 1] as f64),
        ));
    }
    for i in 0..ntest {
        let o = (ntrain + i) * 2;
        test.push((
            clean(raw[o] as f64).clamp(-1.2, 1.2),
            clean(raw[o + 1] as f64),
        ));
    }
    let json = match poly_fit(&train, &test, degree, lambda) {
        Ok((coef, tr, te, r2tr, r2te)) => format!(
            "{{\"degree\":{},\"lambda\":{},\"coef\":{},\"trainMse\":{},\"testMse\":{},\"trainR2\":{},\"testR2\":{},\"nTrain\":{},\"nTest\":{}}}",
            degree,
            num(lambda),
            json_f64_arr(&coef),
            num(tr),
            num(te),
            num(r2tr),
            num(r2te),
            ntrain,
            ntest
        ),
        Err(()) => format!(
            "{{\"error\":\"singular\",\"degree\":{},\"lambda\":{},\"coef\":[],\"trainMse\":0,\"testMse\":0,\"trainR2\":0,\"testR2\":0,\"nTrain\":{},\"nTest\":{}}}",
            degree,
            num(lambda),
            ntrain,
            ntest
        ),
    };
    publish(&json)
}

// ---------------------------------------------------------------------------
// 5. Neural network — 2 -> H -> 1 MLP with tanh / ReLU hidden units, Adam
// ---------------------------------------------------------------------------

#[derive(Clone)]
struct Mlp {
    pts: Vec<(f64, f64, u8)>,
    h: usize,
    act: u8, // 0 = tanh, 1 = relu
    lr: f64,
    epoch: u32,
    w1: [f64; MAX_H * 2],
    b1: [f64; MAX_H],
    w2: [f64; MAX_H],
    b2: f64,
    mw1: [f64; MAX_H * 2],
    vw1: [f64; MAX_H * 2],
    mb1: [f64; MAX_H],
    vb1: [f64; MAX_H],
    mw2: [f64; MAX_H],
    vw2: [f64; MAX_H],
    mb2: f64,
    vb2: f64,
    t: u32,
}

static mut NN: Option<Mlp> = None;

fn act_f(act: u8, z: f64) -> f64 {
    if act == 1 {
        z.max(0.0)
    } else {
        z.tanh()
    }
}

fn act_d(act: u8, z: f64, a: f64) -> f64 {
    if act == 1 {
        if z > 0.0 {
            1.0
        } else {
            0.0
        }
    } else {
        1.0 - a * a
    }
}

impl Mlp {
    fn forward(&self, x: f64, y: f64, a1: &mut [f64; MAX_H]) -> f64 {
        let mut z2 = self.b2;
        for j in 0..self.h {
            let z = self.b1[j] + self.w1[j * 2] * x + self.w1[j * 2 + 1] * y;
            let a = act_f(self.act, z);
            a1[j] = a;
            z2 += self.w2[j] * a;
        }
        sigmoid(z2)
    }

    fn eval(&self) -> (f64, f64) {
        if self.pts.is_empty() {
            return (0.693, 0.0);
        }
        let mut loss = 0.0;
        let mut correct = 0u32;
        let mut a1 = [0.0f64; MAX_H];
        for &(x, y, c) in &self.pts {
            let p = self.forward(x, y, &mut a1).clamp(1e-9, 1.0 - 1e-9);
            let t = c as f64;
            loss += -(t * p.ln() + (1.0 - t) * (1.0 - p).ln());
            if (p >= 0.5) == (c == 1) {
                correct += 1;
            }
        }
        (
            loss / self.pts.len() as f64,
            correct as f64 / self.pts.len() as f64,
        )
    }
}

fn mlp_init(pts: Vec<(f64, f64, u8)>, hidden: u32, lr: f32, act: u32, seed: u32) -> Mlp {
    let h = (hidden as usize).clamp(1, MAX_H);
    let mut rng = Rng::new(seed);
    let lim1 = (6.0 / (2.0 + h as f64)).sqrt();
    let lim2 = (6.0 / (h as f64 + 1.0)).sqrt();
    let mut nn = Mlp {
        pts,
        h,
        act: if act == 1 { 1 } else { 0 },
        lr: clean(lr as f64).clamp(0.001, 1.0),
        epoch: 0,
        w1: [0.0; MAX_H * 2],
        b1: [0.0; MAX_H],
        w2: [0.0; MAX_H],
        b2: 0.0,
        mw1: [0.0; MAX_H * 2],
        vw1: [0.0; MAX_H * 2],
        mb1: [0.0; MAX_H],
        vb1: [0.0; MAX_H],
        mw2: [0.0; MAX_H],
        vw2: [0.0; MAX_H],
        mb2: 0.0,
        vb2: 0.0,
        t: 0,
    };
    for i in 0..(h * 2) {
        nn.w1[i] = (rng.f64() * 2.0 - 1.0) * lim1;
    }
    for j in 0..h {
        nn.w2[j] = (rng.f64() * 2.0 - 1.0) * lim2;
    }
    nn
}

fn mlp_train_epochs(nn: &mut Mlp, epochs: u32) {
    let n = nn.pts.len();
    if n == 0 {
        return;
    }
    let nf = n as f64;
    let h = nn.h;
    let act = nn.act;
    for _ in 0..epochs {
        let mut gw1 = [0.0f64; MAX_H * 2];
        let mut gb1 = [0.0f64; MAX_H];
        let mut gw2 = [0.0f64; MAX_H];
        let mut gb2 = 0.0f64;
        let mut a1 = [0.0f64; MAX_H];
        let mut z1 = [0.0f64; MAX_H];
        for &(x, y, c) in &nn.pts {
            let mut z2 = nn.b2;
            for j in 0..h {
                z1[j] = nn.b1[j] + nn.w1[j * 2] * x + nn.w1[j * 2 + 1] * y;
                let a = act_f(act, z1[j]);
                a1[j] = a;
                z2 += nn.w2[j] * a;
            }
            let p = sigmoid(z2);
            let dz2 = (p - c as f64) / nf;
            gb2 += dz2;
            for j in 0..h {
                gw2[j] += dz2 * a1[j];
            }
            for j in 0..h {
                let da = dz2 * nn.w2[j];
                let dz1 = da * act_d(act, z1[j], a1[j]);
                gb1[j] += dz1;
                gw1[j * 2] += dz1 * x;
                gw1[j * 2 + 1] += dz1 * y;
            }
        }
        nn.t = nn.t.saturating_add(1);
        let t = nn.t as i32;
        let bc1 = 1.0 - 0.9f64.powi(t);
        let bc2 = 1.0 - 0.999f64.powi(t);
        let lr = nn.lr;
        let step_fn = |p: &mut f64, g: f64, m: &mut f64, v: &mut f64| {
            *m = 0.9 * *m + 0.1 * g;
            *v = 0.999 * *v + 0.001 * g * g;
            let mh = *m / bc1;
            let vh = *v / bc2;
            *p -= lr * mh / (vh.sqrt() + 1e-8);
            *p = clean(*p).clamp(-30.0, 30.0);
        };
        for i in 0..(h * 2) {
            let (m, v) = (&mut nn.mw1, &mut nn.vw1);
            step_fn(&mut nn.w1[i], gw1[i], &mut m[i], &mut v[i]);
        }
        for j in 0..h {
            step_fn(&mut nn.b1[j], gb1[j], &mut nn.mb1[j], &mut nn.vb1[j]);
            // Copy through locals to satisfy the borrow checker for w2.
            let mut w = nn.w2[j];
            let mut m = nn.mw2[j];
            let mut v = nn.vw2[j];
            step_fn(&mut w, gw2[j], &mut m, &mut v);
            nn.w2[j] = w;
            nn.mw2[j] = m;
            nn.vw2[j] = v;
        }
        let mut b2 = nn.b2;
        let mut mb2 = nn.mb2;
        let mut vb2 = nn.vb2;
        step_fn(&mut b2, gb2, &mut mb2, &mut vb2);
        nn.b2 = b2;
        nn.mb2 = mb2;
        nn.vb2 = vb2;
    }
    nn.epoch = nn.epoch.saturating_add(epochs);
}

fn nn_json(nn: &Mlp) -> String {
    let (loss, acc) = nn.eval();
    let h = nn.h;
    format!(
        "{{\"epoch\":{},\"hidden\":{},\"lr\":{},\"act\":{},\"loss\":{},\"acc\":{},\"optimizer\":\"adam\",\"w1\":{},\"b1\":{},\"w2\":{},\"b2\":{}}}",
        nn.epoch,
        h,
        num(nn.lr),
        nn.act,
        num(loss),
        num(acc),
        json_f64_arr(&nn.w1[..h * 2]),
        json_f64_arr(&nn.b1[..h]),
        json_f64_arr(&nn.w2[..h]),
        num(nn.b2)
    )
}

#[no_mangle]
pub extern "C" fn ml_nn_init(n: u32, hidden: u32, lr: f32, act: u32, seed: u32) -> u32 {
    let n = (n as usize).clamp(2, 1200);
    let raw = read_in(n * 3);
    let mut pts = Vec::with_capacity(n);
    for i in 0..n {
        pts.push((
            clean(raw[i * 3] as f64).clamp(0.0, 1.0),
            clean(raw[i * 3 + 1] as f64).clamp(0.0, 1.0),
            if raw[i * 3 + 2] >= 0.5 { 1 } else { 0 },
        ));
    }
    let nn = mlp_init(pts, hidden, lr, act, seed);
    let json = nn_json(&nn);
    unsafe {
        let h = nn.h;
        let act = nn.act;
        let w1 = nn.w1;
        let b1 = nn.b1;
        let w2 = nn.w2;
        let b2 = nn.b2;
        NN = Some(nn);
        grid_fill(|x, y| {
            let mut z2 = b2;
            for j in 0..h {
                let z = b1[j] + w1[j * 2] * x + w1[j * 2 + 1] * y;
                z2 += w2[j] * act_f(act, z);
            }
            sigmoid(z2)
        });
    }
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_nn_train(epochs: u32) -> u32 {
    let epochs = epochs.clamp(1, 500);
    let json = unsafe {
        match NN.as_mut() {
            Some(nn) => {
                mlp_train_epochs(nn, epochs);
                let h = nn.h;
                let act = nn.act;
                let w1 = nn.w1;
                let b1 = nn.b1;
                let w2 = nn.w2;
                let b2 = nn.b2;
                let out = nn_json(nn);
                grid_fill(|x, y| {
                    let mut z2 = b2;
                    for j in 0..h {
                        let z = b1[j] + w1[j * 2] * x + w1[j * 2 + 1] * y;
                        z2 += w2[j] * act_f(act, z);
                    }
                    sigmoid(z2)
                });
                out
            }
            None => "{\"error\":\"not initialised\"}".to_string(),
        }
    };
    publish(&json)
}

// ---------------------------------------------------------------------------
// 6. Naive Bayes text classifier (spam / ham)
// ---------------------------------------------------------------------------

#[derive(Default)]
struct Nb {
    vocab: HashMap<String, [u32; 2]>,
    docs: [u32; 2],
    tokens: [u32; 2],
}

static mut NB: Option<Nb> = None;

fn tokenize(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() {
            cur.push(ch.to_ascii_lowercase());
        } else if !cur.is_empty() {
            if cur.len() >= 2 {
                out.push(std::mem::take(&mut cur));
            } else {
                cur.clear();
            }
        }
    }
    if cur.len() >= 2 {
        out.push(cur);
    }
    out
}

fn nb_train_model(lines: &str) -> Nb {
    let mut nb = Nb::default();
    for line in lines.lines() {
        let Some((lab, text)) = line.split_once('\t') else {
            continue;
        };
        let label = match lab.trim() {
            "0" => 0usize,
            "1" => 1usize,
            _ => continue,
        };
        let toks = tokenize(text);
        if toks.is_empty() {
            continue;
        }
        nb.docs[label] += 1;
        nb.tokens[label] += toks.len() as u32;
        for t in toks {
            let e = nb.vocab.entry(t).or_insert([0, 0]);
            e[label] += 1;
        }
    }
    nb
}

fn nb_word_log_odds(nb: &Nb, w: &str) -> (f64, u32, u32) {
    let [c0, c1] = nb.vocab.get(w).copied().unwrap_or([0, 0]);
    let v = nb.vocab.len() as f64;
    let p0 = (c0 as f64 + 1.0) / (nb.tokens[0] as f64 + v + 1.0);
    let p1 = (c1 as f64 + 1.0) / (nb.tokens[1] as f64 + v + 1.0);
    ((p1.ln() - p0.ln()), c0, c1)
}

#[no_mangle]
pub extern "C" fn ml_nb_train(len: u32) -> u32 {
    let n = (len as usize).min(TEXT_CAP);
    let text = unsafe { String::from_utf8_lossy(std::slice::from_raw_parts(ML_TEXT.as_ptr(), n)) }
        .into_owned();
    let nb = nb_train_model(&text);
    let v = nb.vocab.len();
    let mut spam: Vec<(String, f64, u32)> = Vec::new();
    let mut ham: Vec<(String, f64, u32)> = Vec::new();
    for w in nb.vocab.keys() {
        let (s, c0, c1) = nb_word_log_odds(&nb, w);
        if c1 > 0 {
            spam.push((w.clone(), s, c1));
        }
        if c0 > 0 {
            ham.push((w.clone(), s, c0));
        }
    }
    spam.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    ham.sort_by(|a, b| a.1.total_cmp(&b.1).then(a.0.cmp(&b.0)));
    let top = |list: &[(String, f64, u32)]| -> String {
        list.iter()
            .take(8)
            .map(|(w, s, c)| format!("{{\"w\":\"{}\",\"s\":{},\"n\":{}}}", w, num(*s), c))
            .collect::<Vec<_>>()
            .join(",")
    };
    let json = format!(
        "{{\"hamDocs\":{},\"spamDocs\":{},\"vocab\":{},\"hamTokens\":{},\"spamTokens\":{},\"topSpam\":[{}],\"topHam\":[{}]}}",
        nb.docs[0],
        nb.docs[1],
        v,
        nb.tokens[0],
        nb.tokens[1],
        top(&spam),
        top(&ham)
    );
    unsafe {
        NB = Some(nb);
    }
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_nb_predict(len: u32) -> u32 {
    let n = (len as usize).min(TEXT_CAP);
    let text = unsafe { String::from_utf8_lossy(std::slice::from_raw_parts(ML_TEXT.as_ptr(), n)) }
        .into_owned();
    let json = unsafe {
        match NB.as_ref() {
            Some(nb) => {
                let toks = tokenize(&text);
                let v = nb.vocab.len() as f64;
                let total_docs = nb.docs[0] + nb.docs[1];
                let mut logh = ((nb.docs[0] as f64 + 1.0) / (total_docs as f64 + 2.0)).ln();
                let mut logs = ((nb.docs[1] as f64 + 1.0) / (total_docs as f64 + 2.0)).ln();
                let mut counts: HashMap<String, u32> = HashMap::new();
                for t in &toks {
                    *counts.entry(t.clone()).or_insert(0) += 1;
                }
                let mut known = 0usize;
                let mut unknown = 0usize;
                let mut contrib: Vec<(String, f64, u32, u32, u32)> = Vec::new();
                for (w, cnt) in &counts {
                    if let Some(&[c0, c1]) = nb.vocab.get(w) {
                        known += 1;
                        let p0 = (c0 as f64 + 1.0) / (nb.tokens[0] as f64 + v + 1.0);
                        let p1 = (c1 as f64 + 1.0) / (nb.tokens[1] as f64 + v + 1.0);
                        logh += *cnt as f64 * p0.ln();
                        logs += *cnt as f64 * p1.ln();
                        contrib.push((w.clone(), *cnt as f64 * (p1.ln() - p0.ln()), *cnt, c0, c1));
                    } else {
                        unknown += 1;
                    }
                }
                contrib.sort_by(|a, b| b.1.abs().total_cmp(&a.1.abs()).then(a.0.cmp(&b.0)));
                let diff = (logs - logh).clamp(-50.0, 50.0);
                let p_spam = sigmoid(diff);
                let toks_json = contrib
                    .iter()
                    .take(10)
                    .map(|(w, wt, cnt, c0, c1)| {
                        format!(
                            "{{\"w\":\"{}\",\"weight\":{},\"count\":{},\"c0\":{},\"c1\":{}}}",
                            w,
                            num(*wt),
                            cnt,
                            c0,
                            c1
                        )
                    })
                    .collect::<Vec<_>>()
                    .join(",");
                format!(
                    "{{\"label\":{},\"pSpam\":{},\"logit\":{},\"tokenCount\":{},\"known\":{},\"unknown\":{},\"tokens\":[{}]}}",
                    if p_spam >= 0.5 { 1 } else { 0 },
                    num(p_spam),
                    num(diff),
                    toks.len(),
                    known,
                    unknown,
                    toks_json
                )
            }
            None => "{\"error\":\"not trained\"}".to_string(),
        }
    };
    publish(&json)
}

// ---------------------------------------------------------------------------
// 7. Anomaly / fraud detection — transparent score + threshold trade-off
// ---------------------------------------------------------------------------

#[derive(Clone, Copy)]
struct Tx {
    amt: f64,
    hour: f64,
    label: u8,
    score: f64,
}

struct AnomData {
    tx: Vec<Tx>,
    mu: f64,
    sd: f64,
}

static mut ANOM: Option<AnomData> = None;

fn gen_tx(seed: u32, n: u32) -> Vec<Tx> {
    let n = (n as usize).clamp(60, 220);
    let n_high = ((n as f64) * 0.100).round() as usize;
    let n_small = ((n as f64) * 0.065).round() as usize;
    let n_border = ((n as f64) * 0.058).round() as usize;
    let n_base = n.saturating_sub(n_high + n_small + n_border);
    let mut rng = Rng::new(seed);
    let mut rows: Vec<(f64, f64, u8)> = Vec::with_capacity(n);
    for i in 0..n_base {
        let amt = 280.0 + 5600.0 * rng.f64().powf(1.8);
        let mut hour = 8.0 + 14.0 * rng.f64();
        if i % 11 == 0 {
            hour = 22.0 + 1.8 * rng.f64();
        }
        rows.push((amt, hour, 0));
    }
    for _ in 0..n_border {
        let amt = 2600.0 + 3800.0 * rng.f64();
        let hour = 19.0 + 2.8 * rng.f64();
        rows.push((amt, hour, 0));
    }
    for _ in 0..n_high {
        let amt = 14000.0 * (1.0 + 6.5 * rng.f64().powi(2));
        let hour = if rng.f64() < 0.75 {
            0.0 + 5.5 * rng.f64()
        } else {
            22.0 + 1.9 * rng.f64()
        };
        rows.push((amt, hour, 1));
    }
    for _ in 0..n_small {
        let amt = 45.0 + 420.0 * rng.f64();
        let hour = 0.5 + 5.0 * rng.f64();
        rows.push((amt, hour, 1));
    }
    // Deterministic Fisher-Yates shuffle so the stream mixes normal + fraud.
    for i in (1..rows.len()).rev() {
        let j = (rng.f64() * (i + 1) as f64) as usize % (i + 1);
        rows.swap(i, j);
    }
    let logs: Vec<f64> = rows.iter().map(|r| (r.0 + 1.0).ln()).collect();
    let mu = logs.iter().sum::<f64>() / logs.len() as f64;
    let var = logs.iter().map(|l| (l - mu).powi(2)).sum::<f64>() / logs.len() as f64;
    let sd = var.sqrt().max(1e-6);
    rows.iter()
        .zip(logs.iter())
        .map(|(&(amt, hour, label), &l)| {
            let z = ((l - mu) / sd).abs();
            let night = if hour < 7.0 || hour >= 22.0 { 1.0 } else { 0.0 };
            // A low-amount night test also gets a small bump for unusually tiny values.
            let tiny = if (l - mu).abs() > 0.0 && l < mu - 1.2 * sd {
                0.35
            } else {
                0.0
            };
            Tx {
                amt,
                hour,
                label,
                score: z + 0.95 * night + tiny,
            }
        })
        .collect()
}

fn anom_metrics(tx: &[Tx], thresh: f64) -> (u32, u32, u32, u32) {
    let mut tp = 0;
    let mut fp = 0;
    let mut tn = 0;
    let mut fn_ = 0;
    for t in tx {
        let flagged = t.score >= thresh;
        match (t.label, flagged) {
            (1, true) => tp += 1,
            (0, true) => fp += 1,
            (0, false) => tn += 1,
            _ => fn_ += 1,
        }
    }
    (tp, fp, tn, fn_)
}

fn anom_json(data: &AnomData) -> String {
    let mut s = String::new();
    let fraud = data.tx.iter().filter(|t| t.label == 1).count();
    let _ = write!(
        s,
        "{{\"n\":{},\"mu\":{},\"sd\":{},\"fraudTotal\":{},\"legitTotal\":{},\"tx\":[",
        data.tx.len(),
        num(data.mu),
        num(data.sd),
        fraud,
        data.tx.len() - fraud
    );
    for (i, t) in data.tx.iter().enumerate() {
        if i > 0 {
            s.push(',');
        }
        let _ = write!(
            s,
            "[{},{},{},{}]",
            num(t.amt),
            num(t.hour),
            t.label,
            num(t.score)
        );
    }
    s.push_str("]}");
    s
}

#[no_mangle]
pub extern "C" fn ml_anom_new(seed: u32, n: u32) -> u32 {
    let tx = gen_tx(seed, n);
    let logs: Vec<f64> = tx.iter().map(|t| (t.amt + 1.0).ln()).collect();
    let mu = logs.iter().sum::<f64>() / logs.len().max(1) as f64;
    let var = logs.iter().map(|l| (l - mu).powi(2)).sum::<f64>() / logs.len().max(1) as f64;
    let sd = var.sqrt().max(1e-6);
    let data = AnomData { tx, mu, sd };
    let json = anom_json(&data);
    unsafe {
        ANOM = Some(data);
    }
    publish(&json)
}

#[no_mangle]
pub extern "C" fn ml_anom_eval(thresh: f32) -> u32 {
    let thresh = clean(thresh as f64).clamp(0.0, 10.0);
    let json = unsafe {
        match ANOM.as_ref() {
            Some(d) => {
                let (tp, fp, tn, fn_) = anom_metrics(&d.tx, thresh);
                let prec = if tp + fp == 0 {
                    0.0
                } else {
                    tp as f64 / (tp + fp) as f64
                };
                let rec = if tp + fn_ == 0 {
                    0.0
                } else {
                    tp as f64 / (tp + fn_) as f64
                };
                let f1 = if prec + rec == 0.0 {
                    0.0
                } else {
                    2.0 * prec * rec / (prec + rec)
                };
                let total = (tp + fp + tn + fn_) as f64;
                let acc = if total == 0.0 {
                    0.0
                } else {
                    (tp + tn) as f64 / total
                };
                format!(
                    "{{\"threshold\":{},\"tp\":{},\"fp\":{},\"tn\":{},\"fn\":{},\"precision\":{},\"recall\":{},\"f1\":{},\"accuracy\":{},\"flagged\":{},\"fraudTotal\":{},\"legitTotal\":{}}}",
                    num(thresh),
                    tp,
                    fp,
                    tn,
                    fn_,
                    num(prec),
                    num(rec),
                    num(f1),
                    num(acc),
                    tp + fp,
                    tp + fn_,
                    fp + tn
                )
            }
            None => "{\"error\":\"no data\"}".to_string(),
        }
    };
    publish(&json)
}

// ---------------------------------------------------------------------------
// 8. Algorithm chooser — engineer's selection heuristics (ids shared with UI catalog)
// ---------------------------------------------------------------------------
//
// Answers:
//   task:    0 regression · 1 classification · 2 clustering · 3 dim-reduce
//            4 text/sequence · 5 recommend · 6 control (RL)
//   labels:  0 none · 1 a few · 2 many
//   data:    0 tabular · 1 text · 2 image/audio · 3 time series
//   size:    0 small · 1 medium · 2 large
//   explain: 0 doesn't matter · 1 nice · 2 must explain
//   latency: 0 no hard limit · 1 strict (real-time / edge)
//   nonlinear: 0 mostly linear · 1 complex / unknown
//
// Algorithm ids:
//  0 Linear Regression        1 Ridge / Lasso          2 Logistic Regression
//  3 Decision Tree            4 Random Forest          5 Gradient Boosting
//  6 SVM (RBF)                7 k-Nearest Neighbours   8 Naive Bayes
//  9 k-Means                 10 Hierarchical          11 DBSCAN
// 12 PCA                     13 Autoencoder           14 MLP
// 15 CNN                     16 RNN / LSTM            17 Transformer / LLM
// 18 Q-Learning / DQN        19 Policy Gradient / PPO 20 Collaborative Filtering

const N_CHOOSE: usize = 21;

fn choose_scores(
    task: u32,
    labels: u32,
    data: u32,
    size: u32,
    explain: u32,
    latency: u32,
    nonlinear: u32,
) -> [f64; N_CHOOSE] {
    let mut s = [0.0f64; N_CHOOSE];
    let explainable = [0usize, 1, 2, 3, 7, 8, 9, 12];
    let is_deep = [13usize, 14, 15, 16, 17, 18, 19];
    match task {
        0 => {
            s[0] += 55.0;
            s[1] += 52.0;
            s[3] += 24.0;
            s[4] += 32.0;
            s[5] += 40.0;
            s[6] += 16.0;
            s[7] += 14.0;
            s[14] += 26.0;
            s[16] += 14.0;
        }
        1 => {
            s[2] += 50.0;
            s[3] += 30.0;
            s[4] += 34.0;
            s[5] += 38.0;
            s[6] += 34.0;
            s[7] += 28.0;
            s[8] += 32.0;
            s[14] += 28.0;
            s[15] += 26.0;
            s[16] += 16.0;
            s[17] += 16.0;
        }
        2 => {
            s[9] += 56.0;
            s[10] += 44.0;
            s[11] += 48.0;
            s[12] += 14.0;
            s[13] += 12.0;
        }
        3 => {
            s[12] += 58.0;
            s[13] += 44.0;
            s[9] += 8.0;
            s[11] += 8.0;
        }
        4 => {
            s[17] += 46.0;
            s[16] += 32.0;
            s[8] += 24.0;
            s[2] += 18.0;
            s[15] += 8.0;
            s[5] += 12.0;
            s[14] += 12.0;
        }
        5 => {
            s[20] += 70.0;
            s[9] += 10.0;
        }
        6 => {
            s[18] += 62.0;
            s[19] += 65.0;
        }
        _ => {}
    }
    // Labels available.
    match labels {
        0 => {
            for i in 0..=8 {
                s[i] -= 25.0;
            }
            for i in [14usize, 15, 16, 17] {
                s[i] -= 25.0;
            }
            for i in [9usize, 10, 11, 12, 13] {
                s[i] += 12.0;
            }
        }
        1 => {
            for i in 0..=8 {
                s[i] += 3.0;
            }
            s[3] += 4.0;
            s[8] += 4.0;
            s[15] -= 8.0;
            s[17] -= 8.0;
        }
        _ => {
            for i in [14usize, 15, 17] {
                s[i] += 8.0;
            }
        }
    }
    // Data modality.
    match data {
        0 => {
            s[0] += 4.0;
            s[1] += 4.0;
            s[2] += 4.0;
            s[3] += 6.0;
            s[4] += 8.0;
            s[5] += 8.0;
            s[15] -= 14.0;
            s[17] -= 10.0;
            s[13] -= 6.0;
        }
        1 => {
            s[8] += 16.0;
            s[17] += 14.0;
            s[16] += 8.0;
            s[2] += 4.0;
            s[15] -= 10.0;
        }
        2 => {
            s[15] += 28.0;
            s[13] += 12.0;
            s[14] += 4.0;
            s[8] -= 10.0;
            s[0] -= 8.0;
            s[1] -= 8.0;
        }
        3 => {
            s[16] += 16.0;
            s[5] += 8.0;
            s[17] += 6.0;
            s[15] -= 8.0;
            s[7] -= 4.0;
        }
        _ => {}
    }
    // Dataset size.
    match size {
        0 => {
            for i in [0usize, 1, 2] {
                s[i] += 3.0;
            }
            s[3] += 4.0;
            s[7] += 8.0;
            s[8] += 4.0;
            s[15] -= 10.0;
            s[17] -= 12.0;
            s[13] -= 6.0;
            s[5] -= 4.0;
        }
        2 => {
            s[5] += 8.0;
            s[4] += 4.0;
            s[14] += 4.0;
            s[15] += 8.0;
            s[17] += 10.0;
            s[2] += 3.0;
            s[7] -= 10.0;
            s[10] -= 8.0;
            s[6] -= 6.0;
        }
        _ => {}
    }
    // Explainability requirement.
    if explain == 2 {
        for i in 0..N_CHOOSE {
            if explainable.contains(&i) {
                s[i] += if i == 3 || i == 8 { 10.0 } else { 8.0 };
            } else if is_deep.contains(&i) || i == 4 || i == 5 || i == 6 {
                s[i] -= 10.0;
            }
        }
    } else if explain == 0 {
        s[5] += 3.0;
        s[14] += 3.0;
        s[15] += 3.0;
        s[17] += 4.0;
    }
    // Latency / edge requirement.
    if latency == 1 {
        for i in [0usize, 1, 2, 3, 8, 9, 12] {
            s[i] += 6.0;
        }
        for i in [4usize, 7, 6] {
            s[i] -= 6.0;
        }
        s[5] -= 4.0;
        s[13] -= 4.0;
        s[14] -= 2.0;
        s[15] -= 3.0;
        s[16] -= 5.0;
        s[17] -= 10.0;
        s[18] += 2.0;
        s[19] += 2.0;
    }
    // Linear vs nonlinear.
    if nonlinear == 0 {
        for i in [0usize, 1, 2] {
            s[i] += 10.0;
        }
        s[12] += 4.0;
        for i in [4usize, 5, 6, 14, 15, 16, 17] {
            s[i] -= 5.0;
        }
        s[13] -= 5.0;
        s[11] -= 6.0;
    } else {
        for i in [6usize, 4, 5, 7, 11, 13, 14, 15, 16, 17] {
            s[i] += 8.0;
        }
        for i in [0usize, 1, 2] {
            s[i] -= 8.0;
        }
        s[12] -= 4.0;
    }
    for v in s.iter_mut() {
        *v = clean(*v);
    }
    s
}

#[no_mangle]
pub extern "C" fn ml_choose(
    task: u32,
    labels: u32,
    data: u32,
    size: u32,
    explain: u32,
    latency: u32,
    nonlinear: u32,
) -> u32 {
    let s = choose_scores(task, labels, data, size, explain, latency, nonlinear);
    let mut order: Vec<usize> = (0..N_CHOOSE).collect();
    order.sort_by(|&a, &b| s[b].total_cmp(&s[a]).then(a.cmp(&b)));
    let parts: Vec<String> = order
        .iter()
        .map(|&i| format!("{{\"id\":{},\"s\":{}}}", i, num(s[i])))
        .collect();
    publish(&format!(
        "{{\"rank\":[{}],\"profile\":[{},{},{},{},{},{},{}]}}",
        parts.join(","),
        task,
        labels,
        data,
        size,
        explain,
        latency,
        nonlinear
    ))
}

// ---------------------------------------------------------------------------
// Unit tests (pure cores — safe to run in parallel; ABI is tested in Node)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn linreg_recovers_exact_line_and_gd_converges() {
        let pts: Vec<(f64, f64)> = (0..40)
            .map(|i| {
                let x = i as f64 / 39.0;
                (x, 0.8 * x + 0.1)
            })
            .collect();
        let (w, b) = lin_ols(&pts);
        assert!((w - 0.8).abs() < 1e-9);
        assert!((b - 0.1).abs() < 1e-9);
        let mut wg = 0.0;
        let mut bg = 0.0;
        for _ in 0..20000 {
            let mut gw = 0.0;
            let mut gb = 0.0;
            for &(x, y) in &pts {
                let e = wg * x + bg - y;
                gw += e * x;
                gb += e;
            }
            wg -= 0.5 * 2.0 * gw / pts.len() as f64;
            bg -= 0.5 * 2.0 * gb / pts.len() as f64;
        }
        assert!(lin_mse(&pts, wg, bg) < 1e-6);
        assert!(lin_r2(&pts, w * 0.5, b * 0.5) < 1.0);
    }

    #[test]
    fn classifier_cores_separate_two_clusters() {
        let mut pts = Vec::new();
        for i in 0..24 {
            let j = i as f64;
            pts.push((0.15 + 0.12 * (j % 4.0), 0.2 + 0.1 * (j / 4.0), 0));
            pts.push((0.8 + 0.04 * (j % 3.0), 0.75 + 0.05 * (j / 3.0), 1));
        }
        // logistic
        let (mut w1, mut w2, mut b) = (0.0, 0.0, 0.0);
        for _ in 0..400 {
            let (mut g1, mut g2, mut gb) = (0.0, 0.0, 0.0);
            for &(x, y, c) in &pts {
                let g = sigmoid(w1 * x + w2 * y + b) - c as f64;
                g1 += g * x;
                g2 += g * y;
                gb += g;
            }
            let n = pts.len() as f64;
            w1 -= 3.0 * g1 / n;
            w2 -= 3.0 * g2 / n;
            b -= 3.0 * gb / n;
        }
        let conf = cls_confusion(&pts, |x, y| {
            if sigmoid(w1 * x + w2 * y + b) >= 0.5 {
                1
            } else {
                0
            }
        });
        assert!(conf.acc() > 0.98);
        // kNN LOO
        let mut correct = 0;
        for (i, &(x, y, l)) in pts.iter().enumerate() {
            let (pos, tot) = knn_vote(&pts, x, y, 3, Some(i));
            if (pos * 2 >= tot) == (l == 1) {
                correct += 1;
            }
        }
        assert!(correct as f64 / pts.len() as f64 > 0.95);
        // tree
        let idxs: Vec<usize> = (0..pts.len()).collect();
        let mut nodes = Vec::new();
        tree_build(&idxs, &pts, 0, 3, 1, &mut nodes);
        let c2 = cls_confusion(&pts, |x, y| {
            if tree_predict(&nodes, x, y) >= 0.5 {
                1
            } else {
                0
            }
        });
        assert!(c2.acc() > 0.98);
        let (depth, leaves) = tree_stats(&nodes, 0, 0);
        assert!(depth >= 1 && leaves >= 2);
    }

    #[test]
    fn kmeans_converges_on_two_blobs_and_elbow_helper_works() {
        let mut pts = Vec::new();
        for i in 0..30 {
            let t = i as f64 / 30.0;
            pts.push((
                0.2 + 0.03 * (i % 5) as f64,
                0.25 + 0.02 * (i / 5) as f64 + 0.01 * t,
            ));
            pts.push((0.75 + 0.02 * (i % 4) as f64, 0.7 + 0.015 * (i / 4) as f64));
        }
        let mut st = km_init(&pts, 2, 42);
        assert_eq!(st.cent.len(), 2);
        for _ in 0..30 {
            km_step(&mut st);
            if !st.changed {
                break;
            }
        }
        assert!(!st.changed);
        assert!(st.inertia < 0.35, "inertia={}", st.inertia);
        let mut prev = f64::INFINITY;
        let mut final_i = 0.0;
        for k in 1..=3usize {
            let mut tr = km_init(&pts, k, 100 + k as u32);
            for _ in 0..40 {
                km_step(&mut tr);
                if !tr.changed {
                    break;
                }
            }
            if k == 1 {
                prev = tr.inertia;
            }
            final_i = tr.inertia;
        }
        assert!(final_i < prev);
        let _ = 100 + 3;
    }

    #[test]
    fn poly_ridge_fits_smooth_curve_and_regularises() {
        let mk = || -> Vec<(f64, f64)> {
            let mut v = Vec::new();
            for i in 0..40 {
                let x = -1.0 + 2.0 * i as f64 / 39.0;
                v.push((x, (1.5 * x).sin() + 0.15 * x * x));
            }
            v
        };
        let train = mk();
        let test = mk();
        let (c3, tr3, te3, _, _) = poly_fit(&train, &test, 3, 0.0001).unwrap();
        assert!(tr3 < 0.02 && te3 < 0.05);
        let (c9, tr9, te9, _, _) = poly_fit(&train, &test, 9, 0.0001).unwrap();
        assert!(tr9 <= tr3 + 1e-6);
        assert!(te9 < 0.05);
        let (c9r, tr9r, te9r, _, _) = poly_fit(&train, &test, 9, 0.01).unwrap();
        assert!(c9r.len() == 10 && c9.len() == 10);
        assert!(te9r < 0.1 && tr9r >= tr9 - 1e-9);
        // Chebyshev evaluation matches basis expansion.
        let x = 0.37;
        let phi = cheb_phi(x, 9);
        let dot: f64 = phi.iter().zip(c3.iter()).map(|(a, b)| a * b).sum();
        assert!((cheb_eval(&c3, x) - dot).abs() < 1e-9);
    }

    #[test]
    fn mlp_learns_xor() {
        let pts = vec![
            (0.15, 0.15, 0),
            (0.25, 0.2, 0),
            (0.18, 0.28, 0),
            (0.22, 0.12, 0),
            (0.85, 0.85, 0),
            (0.78, 0.9, 0),
            (0.9, 0.78, 0),
            (0.82, 0.82, 0),
            (0.15, 0.85, 1),
            (0.25, 0.8, 1),
            (0.12, 0.9, 1),
            (0.2, 0.78, 1),
            (0.85, 0.15, 1),
            (0.78, 0.2, 1),
            (0.9, 0.25, 1),
            (0.82, 0.12, 1),
        ];
        let mut nn = mlp_init(pts, 4, 0.08, 0, 7);
        mlp_train_epochs(&mut nn, 600);
        let (loss, acc) = nn.eval();
        assert!(acc >= 0.99, "acc={acc} loss={loss}");
        assert!(loss < 0.08, "loss={loss}");
    }

    #[test]
    fn naive_bayes_learns_spam_words() {
        let lines = "0\tproject meeting tomorrow at ten\n\
                     0\tplease review the design document\n\
                     0\tlunch with the team after class\n\
                     1\twin a free lottery prize now\n\
                     1\tclaim your free cash bonus today\n\
                     1\turgent lottery winner claim cash";
        let nb = nb_train_model(lines);
        assert_eq!(nb.docs, [3, 3]);
        let (s_spam, _, _) = nb_word_log_odds(&nb, "lottery");
        assert!(s_spam > 0.5);
        let (s_ham, _, _) = nb_word_log_odds(&nb, "meeting");
        assert!(s_ham < -0.5);
        let toks = tokenize("WIN a Free lottery, NOW!");
        assert_eq!(toks, vec!["win", "free", "lottery", "now"]);
    }

    #[test]
    fn anomaly_generator_has_fraud_and_threshold_tradeoff() {
        let tx = gen_tx(2026, 140);
        assert_eq!(tx.len(), 140);
        let fraud = tx.iter().filter(|t| t.label == 1).count();
        assert!(fraud >= 20 && fraud < 60);
        let (tp_hi, fp_hi, _, fn_hi) = anom_metrics(&tx, 1.2);
        let (tp_lo, fp_lo, _, fn_lo) = anom_metrics(&tx, 3.0);
        assert!(fp_hi >= fp_lo);
        assert!(tp_hi >= tp_lo);
        assert!(fn_lo >= fn_hi);
    }

    #[test]
    fn chooser_picks_sensible_algorithms() {
        let top = |t, l, d, sz, ex, lat, nl| -> usize {
            let s = choose_scores(t, l, d, sz, ex, lat, nl);
            let mut idx: Vec<usize> = (0..N_CHOOSE).collect();
            idx.sort_by(|&a, &b| s[b].total_cmp(&s[a]).then(a.cmp(&b)));
            idx[0]
        };
        // house price, tabular, many labels, must explain, linear
        assert_eq!(top(0, 2, 0, 1, 2, 0, 0), 0);
        // image classification, many labels, large, black box
        assert_eq!(top(1, 2, 2, 2, 0, 0, 1), 15);
        // text generation with lots of data
        assert_eq!(top(4, 2, 1, 2, 0, 0, 1), 17);
        // control / RL
        assert!(matches!(top(6, 0, 0, 1, 0, 0, 1), 18 | 19));
        // customer segmentation, no labels, simple blobs
        assert_eq!(top(2, 0, 0, 1, 0, 0, 0), 9);
        // recommendations
        assert_eq!(top(5, 0, 0, 2, 0, 0, 0), 20);
        // compress tabular, no labels, must explain -> PCA
        assert_eq!(top(3, 0, 0, 1, 2, 0, 0), 12);
        // spam filter, text, few labels, must explain -> NB
        assert_eq!(top(1, 1, 1, 0, 2, 0, 1), 8);
    }
}
