//! Rust logic compiled to WebAssembly — runs entirely in the visitor's
//! browser on the static GitHub Pages site. No server, no local files,
//! no wasm-bindgen: plain `extern "C"` functions taking/returning
//! integers (pointers are byte offsets into the exported memory).
//!
//! Exports:
//!   snake_new(seed_lo, seed_hi) / snake_move(dir) / snake_state()
//!       dir: 0 keep, 1 up, 2 down, 3 left, 4 right
//!   state_ptr() / state_len()   JSON state buffer (written by Rust)
//!   bench_ptr() / sort_u32(ptr, len) -> weighted checksum
//!   text_buf_ptr() / pat_buf_ptr() / analyze_text(tlen, plen, icase)
//!       publishes {"bytes","lines","words","matches","match_lines",
//!                  "top_words"} JSON into the state buffer

mod cn;
mod ml;
use std::collections::{HashMap, VecDeque};

// ---------------------------------------------------------------------------
// Tiny std-only PRNG (xorshift64*), same as the native server uses.
// ---------------------------------------------------------------------------
#[derive(Debug)]
struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Rng(if seed == 0 {
            0x9E37_79B9_7F4A_7C15
        } else {
            seed
        })
    }
    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(2_685_821_657_736_338_717)
    }
    fn below(&mut self, n: u64) -> u64 {
        if n == 0 {
            0
        } else {
            self.next_u64() % n
        }
    }
}

// ---------------------------------------------------------------------------
// Snake engine (logic ported from src/games.rs, minus Instant/SystemTime)
// ---------------------------------------------------------------------------
const W: i32 = 20;
const H: i32 = 20;

#[derive(Debug)]
struct Engine {
    pos: (f32, f32),
    angle: f32,
    target: f32,
    speed: f32,
    trail: VecDeque<(f32, f32)>, // newest first, spaced ~0.08 apart
    length: f32,
    pending: f32,
    food: (f32, f32),
    score: u32,
    alive: bool,
    won: bool,
    rng: Rng,
}

fn wrap_angle(a: f32) -> f32 {
    let mut a = a % (2.0 * std::f32::consts::PI);
    if a > std::f32::consts::PI {
        a -= 2.0 * std::f32::consts::PI;
    }
    if a < -std::f32::consts::PI {
        a += 2.0 * std::f32::consts::PI;
    }
    a
}

fn dist(a: (f32, f32), b: (f32, f32)) -> f32 {
    let dx = a.0 - b.0;
    let dy = a.1 - b.1;
    (dx * dx + dy * dy).sqrt()
}

impl Engine {
    fn new(rng: Rng) -> Self {
        let mut trail = VecDeque::new();
        for i in 0..48 {
            trail.push_back((9.5 - i as f32 * 0.08, 10.0));
        }
        let mut e = Engine {
            pos: (9.5, 10.0),
            angle: 0.0,
            target: 0.0,
            speed: 6.0,
            trail,
            length: 3.4,
            pending: 0.0,
            food: (15.0, 10.0),
            score: 0,
            alive: true,
            won: false,
            rng,
        };
        e.spawn_food();
        e
    }

    fn spawn_food(&mut self) {
        for _ in 0..32 {
            let x = 1.0 + (self.rng.below(1800) as f32) / 100.0;
            let y = 1.0 + (self.rng.below(1800) as f32) / 100.0;
            let cand = (x, y);
            if self.trail.iter().all(|p| dist(cand, *p) >= 1.0) {
                self.food = cand;
                return;
            }
        }
        // Fallback: first integer cell far from the trail.
        for ix in 1..19 {
            for iy in 1..19 {
                let cand = (ix as f32 + 0.5, iy as f32 + 0.5);
                if self.trail.iter().all(|p| dist(cand, *p) >= 1.0) {
                    self.food = cand;
                    self.won = false;
                    return;
                }
            }
        }
        self.won = true;
    }

    fn set_dir_code(&mut self, code: u32) {
        let cand = match code {
            1 => -std::f32::consts::FRAC_PI_2,
            2 => std::f32::consts::FRAC_PI_2,
            3 => std::f32::consts::PI,
            4 => 0.0,
            _ => return,
        };
        // Reject near-reversals (dot product with current heading < -0.8).
        if wrap_angle(cand - self.angle).abs() > 2.5 {
            return;
        }
        self.target = cand;
    }

    fn trim_trail(&mut self) {
        let limit = self.length + 1.5;
        let mut cum = 0.0f32;
        let mut prev = self.pos;
        let mut keep = self.trail.len();
        for (i, p) in self.trail.iter().enumerate() {
            cum += dist(prev, *p);
            prev = *p;
            if cum > limit {
                keep = i + 1;
                break;
            }
        }
        while self.trail.len() > keep {
            self.trail.pop_back();
        }
    }

    fn hit_self(&self) -> bool {
        let mut cum = 0.0f32;
        let mut prev = self.pos;
        for p in self.trail.iter() {
            cum += dist(prev, *p);
            prev = *p;
            if cum > 1.65 && dist(self.pos, *p) < 0.62 {
                return true;
            }
        }
        false
    }

    fn step_dt(&mut self, dt_ms: f32) {
        if !self.alive || self.won {
            return;
        }
        let dt = (dt_ms / 1000.0).min(0.05);
        if dt <= 0.0 {
            return;
        }
        let n = ((dt / 0.008).ceil() as u32).max(1);
        let h = dt / n as f32;
        for _ in 0..n {
            if !self.alive {
                break;
            }
            let d = wrap_angle(self.target - self.angle);
            self.angle += d * (1.0 - (-12.0 * h).exp());
            self.pos.0 += self.angle.cos() * self.speed * h;
            self.pos.1 += self.angle.sin() * self.speed * h;
            if let Some(front) = self.trail.front() {
                if dist(self.pos, *front) >= 0.08 {
                    self.trail.push_front(self.pos);
                }
            }
            let g = self.pending.min(3.0 * h);
            self.pending -= g;
            self.length += g;
            self.trim_trail();
            if dist(self.pos, self.food) < 0.75 {
                self.score += 10;
                self.pending += 0.9;
                self.speed = (self.speed + 0.12).min(12.0);
                self.spawn_food();
            }
            if self.pos.0 < 0.35 || self.pos.0 > 19.65 || self.pos.1 < 0.35 || self.pos.1 > 19.65 {
                self.alive = false;
                break;
            }
            if self.hit_self() {
                self.alive = false;
                break;
            }
        }
    }

    fn sample_body(&self) -> Vec<(f32, f32)> {
        let mut out = Vec::new();
        let mut cum = 0.0f32;
        let mut next_at = 0.0f32;
        let mut prev = self.pos;
        out.push(self.pos);
        next_at += 0.55;
        for p in self.trail.iter() {
            let seg = dist(prev, *p);
            while cum + seg >= next_at && next_at <= self.length {
                let t = if seg > 0.0 {
                    (next_at - cum) / seg
                } else {
                    0.0
                };
                out.push((prev.0 + (p.0 - prev.0) * t, prev.1 + (p.1 - prev.1) * t));
                next_at += 0.55;
            }
            cum += seg;
            prev = *p;
            if cum >= self.length + 0.55 {
                break;
            }
        }
        out
    }

    fn dir_name(&self) -> &'static str {
        let a = wrap_angle(self.angle);
        let h = std::f32::consts::FRAC_PI_2;
        if a.abs() < h / 2.0 {
            "right"
        } else if a > h / 2.0 && a < 3.0 * h / 2.0 {
            "down"
        } else if a < -h / 2.0 && a > -3.0 * h / 2.0 {
            "up"
        } else {
            "left"
        }
    }

    fn to_json(&self) -> String {
        let cells: Vec<String> = self
            .sample_body()
            .iter()
            .map(|(x, y)| format!("[{x:.2},{y:.2}]"))
            .collect();
        format!(
            "{{\"snake\":[{}],\"food\":[{:.2},{:.2}],\"dir\":\"{}\",\"score\":{},\"alive\":{},\"won\":{},\"width\":{W},\"height\":{H},\"speed\":{:.1}}}",
            cells.join(","),
            self.food.0,
            self.food.1,
            self.dir_name(),
            self.score,
            self.alive,
            self.won,
            self.speed
        )
    }
}

// ---------------------------------------------------------------------------
// Shared buffers + game singleton (WASM is single-threaded: safe here)
// ---------------------------------------------------------------------------
static mut GAME: Option<Engine> = None;
static mut STATE_BUF: [u8; 16384] = [0; 16384];
static mut STATE_LEN: usize = 0;
static mut BENCH_BUF: [u32; 262144] = [0; 262144];
static mut TEXT_BUF: [u8; 262144] = [0; 262144];
static mut PAT_BUF: [u8; 8192] = [0; 8192];
/// 1024x1024 RGBA image buffer shared with JS for the filter race.
static mut IMG_BUF: [u8; 1024 * 1024 * 4] = [0; 1024 * 1024 * 4];
/// RLE-encoded output buffer (worst case: 2 bytes per input byte).
static mut RLE_BUF: [u8; 1024 * 1024 * 4] = [0; 1024 * 1024 * 4];

/// Stuffing Lab buffers: input payload, encoded stream, destuffed payload.
const STUFF_IN_CAP: usize = 128 * 1024;
const STUFF_OUT_CAP: usize = 1024 * 1024;
const STUFF_DEC_CAP: usize = 512 * 1024;
static mut STUFF_IN: [u8; STUFF_IN_CAP] = [0; STUFF_IN_CAP];
static mut STUFF_OUT: [u8; STUFF_OUT_CAP] = [0; STUFF_OUT_CAP];
static mut STUFF_DEC: [u8; STUFF_DEC_CAP] = [0; STUFF_DEC_CAP];

#[allow(static_mut_refs)]
fn publish(s: &str) {
    let n = s.len().min(16384);
    unsafe {
        std::ptr::copy_nonoverlapping(s.as_bytes().as_ptr(), STATE_BUF.as_mut_ptr(), n);
        STATE_LEN = n;
    }
}

#[allow(static_mut_refs)]
fn publish_game() -> u32 {
    let json = match unsafe { GAME.as_ref() } {
        Some(g) => g.to_json(),
        None => "{}".to_string(),
    };
    publish(&json);
    json.len().min(16384) as u32
}

#[no_mangle]
pub extern "C" fn state_ptr() -> *const u8 {
    #[allow(static_mut_refs)]
    unsafe {
        STATE_BUF.as_ptr()
    }
}

#[no_mangle]
pub extern "C" fn state_len() -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        STATE_LEN as u32
    }
}

#[no_mangle]
pub extern "C" fn snake_new(seed_lo: u32, seed_hi: u32) -> u32 {
    let seed = (seed_lo as u64) | ((seed_hi as u64) << 32);
    #[allow(static_mut_refs)]
    unsafe {
        GAME = Some(Engine::new(Rng::new(seed)));
    }
    publish_game()
}

#[no_mangle]
pub extern "C" fn snake_move(dir_code: u32) -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        match GAME.as_mut() {
            Some(g) => g.set_dir_code(dir_code),
            None => GAME = Some(Engine::new(Rng::new(1))),
        }
    }
    publish_game()
}

/// Steer toward an absolute heading (radians); near-reversals rejected.
#[no_mangle]
pub extern "C" fn snake_set_angle(rad: f32) -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        if let Some(g) = GAME.as_mut() {
            let d = wrap_angle(rad - g.angle);
            if d.abs() < 2.5 {
                g.target = g.angle + d;
            }
        }
    }
    publish_game()
}

/// Advance the simulation by dt milliseconds (continuous steering).
#[no_mangle]
pub extern "C" fn snake_step(dt_ms: f32) -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        if let Some(g) = GAME.as_mut() {
            g.step_dt(dt_ms);
        }
    }
    publish_game()
}

#[no_mangle]
pub extern "C" fn snake_state() -> u32 {
    publish_game()
}

// ---------------------------------------------------------------------------
// Sorting benchmark: JS fills bench memory, Rust sorts it in place.
// ---------------------------------------------------------------------------
#[no_mangle]
pub extern "C" fn bench_ptr() -> *mut u32 {
    #[allow(static_mut_refs)]
    unsafe {
        BENCH_BUF.as_mut_ptr()
    }
}

/// Sorts `len` u32s at byte offset `ptr` ascending and returns a
/// position-weighted checksum (order-sensitive, so JS can verify the
/// Rust sort produced exactly the same result as its own sort).
#[no_mangle]
pub extern "C" fn sort_u32(ptr: u32, len: u32) -> u32 {
    let slice = unsafe { std::slice::from_raw_parts_mut(ptr as *mut u32, len as usize) };
    slice.sort_unstable();
    let mut h: u32 = 0;
    for (i, v) in slice.iter().enumerate() {
        h = h.wrapping_add(v.wrapping_mul(i as u32 + 1));
    }
    h
}

// ---------------------------------------------------------------------------
// Text lab: JS writes text + pattern into buffers, Rust analyzes.
// ---------------------------------------------------------------------------
#[no_mangle]
pub extern "C" fn text_buf_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        TEXT_BUF.as_mut_ptr()
    }
}

#[no_mangle]
pub extern "C" fn pat_buf_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        PAT_BUF.as_mut_ptr()
    }
}

#[no_mangle]
pub extern "C" fn analyze_text(text_len: u32, pat_len: u32, ignore_case: u32) -> u32 {
    let (text_bytes, pat_bytes) = unsafe {
        (
            std::slice::from_raw_parts(TEXT_BUF.as_ptr(), text_len as usize),
            std::slice::from_raw_parts(PAT_BUF.as_ptr(), pat_len as usize),
        )
    };
    let text = String::from_utf8_lossy(text_bytes).into_owned();
    let pat_raw = String::from_utf8_lossy(pat_bytes).into_owned();
    let pat = if ignore_case != 0 {
        pat_raw.to_lowercase()
    } else {
        pat_raw
    };

    let mut match_lines: Vec<usize> = Vec::new();
    let mut words: usize = 0;
    let mut freq: HashMap<String, usize> = HashMap::new();
    for (i, line) in text.lines().enumerate() {
        let hay = if ignore_case != 0 {
            line.to_lowercase()
        } else {
            line.to_string()
        };
        if !pat.is_empty() && hay.contains(&pat) {
            match_lines.push(i + 1);
        }
        for w in line.split_whitespace() {
            words += 1;
            let clean: String = w
                .trim_matches(|c: char| !c.is_alphanumeric())
                .to_lowercase();
            if !clean.is_empty() {
                *freq.entry(clean).or_default() += 1;
            }
        }
    }
    let total_lines = text.lines().count();

    let mut top: Vec<(String, usize)> = freq.into_iter().collect();
    top.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    top.truncate(5);
    let top_json: Vec<String> = top
        .iter()
        .map(|(w, c)| format!("[\"{}\",{c}]", escape(w)))
        .collect();
    let top_str = top_json.join(",");

    let match_str = match_lines
        .iter()
        .take(50)
        .map(|n| n.to_string())
        .collect::<Vec<_>>()
        .join(",");

    let json = format!(
        "{{\"bytes\":{},\"lines\":{},\"words\":{},\"matches\":{},\"match_lines\":[{}],\"truncated_more\":{},\"top_words\":[{}]}}",
        text.len(),
        total_lines,
        words,
        match_lines.len(),
        match_str,
        match_lines.len() > 50,
        top_str
    );
    publish(&json);
    json.len().min(16384) as u32
}

// ---------------------------------------------------------------------------
// Image filters: JS copies pixels into IMG_BUF, Rust filters in place,
// JS reads them back. Algorithms are integer-only and mirrored exactly
// by the page's JavaScript so checksums must match bit-for-bit.
// Modes: 1 grayscale, 2 invert, 3 box blur (radius=r, edge replicate).
// Alpha channel is preserved unchanged in every mode.
// ---------------------------------------------------------------------------
pub fn apply_filter(buf: &mut [u8], w: usize, h: usize, mode: u32, radius: u32) {
    match mode {
        1 => {
            for px in buf.chunks_exact_mut(4) {
                let (r, g, b) = (px[0] as u32, px[1] as u32, px[2] as u32);
                let lum = ((r * 2126 + g * 7152 + b * 722 + 5000) / 10000) as u8;
                px[0] = lum;
                px[1] = lum;
                px[2] = lum;
            }
        }
        2 => {
            for px in buf.chunks_exact_mut(4) {
                px[0] = 255 - px[0];
                px[1] = 255 - px[1];
                px[2] = 255 - px[2];
            }
        }
        3 => {
            let src = buf.to_vec();
            let r = radius as i32;
            let count = ((2 * r + 1) * (2 * r + 1)) as u32;
            for y in 0..h as i32 {
                for x in 0..w as i32 {
                    let (mut sr, mut sg, mut sb) = (0u32, 0u32, 0u32);
                    for dy in -r..=r {
                        let yy = (y + dy).clamp(0, h as i32 - 1) as usize;
                        for dx in -r..=r {
                            let xx = (x + dx).clamp(0, w as i32 - 1) as usize;
                            let i = (yy * w + xx) * 4;
                            sr += src[i] as u32;
                            sg += src[i + 1] as u32;
                            sb += src[i + 2] as u32;
                        }
                    }
                    let o = (y as usize * w + x as usize) * 4;
                    buf[o] = (sr / count) as u8;
                    buf[o + 1] = (sg / count) as u8;
                    buf[o + 2] = (sb / count) as u8;
                }
            }
        }
        _ => {}
    }
}

#[no_mangle]
pub extern "C" fn img_buf_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        IMG_BUF.as_mut_ptr()
    }
}

/// Filters RGBA pixels at byte offset `ptr` in place; returns a
/// wrapping byte-sum checksum of the result for JS to verify against.
#[no_mangle]
pub extern "C" fn image_filter(ptr: u32, len: u32, w: u32, h: u32, mode: u32, radius: u32) -> u32 {
    let slice = unsafe { std::slice::from_raw_parts_mut(ptr as *mut u8, len as usize) };
    apply_filter(slice, w as usize, h as usize, mode, radius);
    slice
        .iter()
        .fold(0u32, |acc, &b| acc.wrapping_add(b as u32))
}

// ---------------------------------------------------------------------------
// Toy RLE codec (teaching demo — NOT AV1): pairs of (count:u8, value:u8).
// ---------------------------------------------------------------------------
pub fn rle_encode_into(src: &[u8], dst: &mut [u8]) -> usize {
    let mut read = 0usize;
    let mut written = 0usize;
    while read < src.len() {
        let val = src[read];
        let mut count = 1usize;
        while read + count < src.len() && src[read + count] == val && count < 255 {
            count += 1;
        }
        if written + 1 >= dst.len() {
            break;
        }
        dst[written] = count as u8;
        dst[written + 1] = val;
        written += 2;
        read += count;
    }
    written
}

pub fn rle_decode_into(src: &[u8], dst: &mut [u8]) -> usize {
    let mut written = 0usize;
    let mut i = 0usize;
    while i + 1 < src.len() && written < dst.len() {
        let count = src[i] as usize;
        let val = src[i + 1];
        let n = count.min(dst.len() - written);
        for slot in &mut dst[written..written + n] {
            *slot = val;
        }
        written += n;
        i += 2;
    }
    written
}

#[no_mangle]
pub extern "C" fn rle_buf_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        RLE_BUF.as_mut_ptr()
    }
}

/// Encodes IMG_BUF[ptr..ptr+len] into RLE_BUF; returns encoded length.
#[no_mangle]
pub extern "C" fn rle_encode(ptr: u32, len: u32) -> u32 {
    let (src, dst) = unsafe {
        (
            std::slice::from_raw_parts(ptr as *const u8, len as usize),
            std::slice::from_raw_parts_mut(RLE_BUF.as_mut_ptr(), RLE_BUF.len()),
        )
    };
    rle_encode_into(src, dst) as u32
}

/// Decodes RLE_BUF[..enc_len] back into IMG_BUF; returns decoded length.
#[no_mangle]
pub extern "C" fn rle_decode(enc_len: u32) -> u32 {
    #[allow(static_mut_refs)]
    let (src, dst) = unsafe {
        (
            std::slice::from_raw_parts(RLE_BUF.as_ptr(), enc_len as usize),
            std::slice::from_raw_parts_mut(IMG_BUF.as_mut_ptr(), IMG_BUF.len()),
        )
    };
    rle_decode_into(src, dst) as u32
}

/// FNV-1a 32-bit — the polyglot lab's shared algorithm.
pub fn fnv1a32(data: &[u8]) -> u32 {
    let mut h: u32 = 2166136261;
    for &b in data {
        h ^= b as u32;
        h = h.wrapping_mul(16777619);
    }
    h
}

#[no_mangle]
pub extern "C" fn fnv1a32_buf(ptr: u32, len: u32) -> u32 {
    let slice = unsafe { std::slice::from_raw_parts(ptr as *const u8, len as usize) };
    fnv1a32(slice)
}

// ---------------------------------------------------------------------------
// Stuffing Lab — bit, CAN, character (DLE), PPP byte, SLIP and COBS stuffing.
// Modes: 1 = bit (HDLC), 2 = CAN, 3 = char (DLE/STX/ETX), 4 = byte (PPP),
//        5 = SLIP, 6 = COBS. Bit modes use ASCII '0'/'1' bytes as input/output.
// ---------------------------------------------------------------------------
const MODE_BIT: u32 = 1;
const MODE_CAN: u32 = 2;
const MODE_CHAR: u32 = 3;
const MODE_BYTE: u32 = 4;
const MODE_SLIP: u32 = 5;
const MODE_COBS: u32 = 6;
const DLE: u8 = 0x10;
const STX: u8 = 0x02;
const ETX: u8 = 0x03;
const PPP_FLAG: u8 = 0x7E;
const PPP_ESC: u8 = 0x7D;
const SLIP_END: u8 = 0xC0;
const SLIP_ESC: u8 = 0xDB;
const SLIP_ESC_END: u8 = 0xDC;
const SLIP_ESC_ESC: u8 = 0xDD;

fn put_byte(dst: &mut [u8], out: &mut usize, b: u8) -> Result<(), ()> {
    if *out >= dst.len() {
        return Err(());
    }
    dst[*out] = b;
    *out += 1;
    Ok(())
}

fn bit_char(b: u8) -> Result<u8, ()> {
    match b {
        b'0' | b'1' => Ok(b),
        _ => Err(()),
    }
}

fn bit_stuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    let mut run = 0u8;
    for &raw in src {
        let b = bit_char(raw)?;
        put_byte(dst, &mut out, b)?;
        if b == b'1' {
            run += 1;
            if run == 5 {
                put_byte(dst, &mut out, b'0')?;
                run = 0;
            }
        } else {
            run = 0;
        }
    }
    Ok(out)
}

fn bit_destuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    let mut run = 0u8;
    for &raw in src {
        let b = bit_char(raw)?;
        if run == 5 {
            if b != b'0' {
                return Err(());
            }
            run = 0;
            continue;
        }
        put_byte(dst, &mut out, b)?;
        if b == b'1' {
            run += 1;
        } else {
            run = 0;
        }
    }
    Ok(out)
}

fn can_stuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    let mut last: u8 = b'0';
    let mut have = false;
    let mut run = 0u8;
    for &raw in src {
        let b = bit_char(raw)?;
        put_byte(dst, &mut out, b)?;
        if have && b == last {
            run += 1;
        } else {
            last = b;
            have = true;
            run = 1;
        }
        if run == 5 {
            let stuff = if b == b'0' { b'1' } else { b'0' };
            put_byte(dst, &mut out, stuff)?;
            last = stuff;
            run = 1;
        }
    }
    Ok(out)
}

fn can_destuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    let mut last: u8 = b'0';
    let mut have = false;
    let mut run = 0u8;
    for &raw in src {
        let b = bit_char(raw)?;
        if run == 5 {
            if have && b == last {
                return Err(());
            }
            last = b;
            have = true;
            run = 1;
            continue;
        }
        put_byte(dst, &mut out, b)?;
        if have && b == last {
            run += 1;
        } else {
            last = b;
            have = true;
            run = 1;
        }
    }
    Ok(out)
}

fn char_stuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    put_byte(dst, &mut out, DLE)?;
    put_byte(dst, &mut out, STX)?;
    for &b in src {
        if b == DLE {
            put_byte(dst, &mut out, DLE)?;
        }
        put_byte(dst, &mut out, b)?;
    }
    put_byte(dst, &mut out, DLE)?;
    put_byte(dst, &mut out, ETX)?;
    Ok(out)
}

fn char_destuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    if src.len() < 4 || src[0] != DLE || src[1] != STX {
        return Err(());
    }
    let mut out = 0usize;
    let mut i = 2usize;
    loop {
        if i >= src.len() {
            return Err(());
        }
        let b = src[i];
        i += 1;
        if b == DLE {
            if i >= src.len() {
                return Err(());
            }
            let n = src[i];
            i += 1;
            if n == ETX {
                if i != src.len() {
                    return Err(());
                }
                return Ok(out);
            } else if n == DLE {
                put_byte(dst, &mut out, DLE)?;
            } else {
                return Err(());
            }
        } else {
            put_byte(dst, &mut out, b)?;
        }
    }
}

fn byte_stuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    put_byte(dst, &mut out, PPP_FLAG)?;
    for &b in src {
        if b == PPP_FLAG || b == PPP_ESC || b < 0x20 {
            put_byte(dst, &mut out, PPP_ESC)?;
            put_byte(dst, &mut out, b ^ 0x20)?;
        } else {
            put_byte(dst, &mut out, b)?;
        }
    }
    put_byte(dst, &mut out, PPP_FLAG)?;
    Ok(out)
}

fn byte_destuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    if src.len() < 2 || src[0] != PPP_FLAG {
        return Err(());
    }
    let mut out = 0usize;
    let mut i = 1usize;
    loop {
        if i >= src.len() {
            return Err(());
        }
        let b = src[i];
        i += 1;
        if b == PPP_FLAG {
            if i != src.len() {
                return Err(());
            }
            return Ok(out);
        }
        if b == PPP_ESC {
            if i >= src.len() {
                return Err(());
            }
            let n = src[i];
            i += 1;
            let orig = n ^ 0x20;
            if !(orig == PPP_FLAG || orig == PPP_ESC || orig < 0x20) {
                return Err(());
            }
            put_byte(dst, &mut out, orig)?;
        } else {
            if b < 0x20 {
                return Err(());
            }
            put_byte(dst, &mut out, b)?;
        }
    }
}

fn slip_stuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    put_byte(dst, &mut out, SLIP_END)?;
    for &b in src {
        match b {
            SLIP_END => {
                put_byte(dst, &mut out, SLIP_ESC)?;
                put_byte(dst, &mut out, SLIP_ESC_END)?;
            }
            SLIP_ESC => {
                put_byte(dst, &mut out, SLIP_ESC)?;
                put_byte(dst, &mut out, SLIP_ESC_ESC)?;
            }
            _ => put_byte(dst, &mut out, b)?,
        }
    }
    put_byte(dst, &mut out, SLIP_END)?;
    Ok(out)
}

fn slip_destuff_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    if src.len() < 2 || src[0] != SLIP_END {
        return Err(());
    }
    let mut out = 0usize;
    let mut i = 1usize;
    loop {
        if i >= src.len() {
            return Err(());
        }
        let b = src[i];
        i += 1;
        if b == SLIP_END {
            if i != src.len() {
                return Err(());
            }
            return Ok(out);
        }
        if b == SLIP_ESC {
            if i >= src.len() {
                return Err(());
            }
            let n = src[i];
            i += 1;
            let orig = match n {
                SLIP_ESC_END => SLIP_END,
                SLIP_ESC_ESC => SLIP_ESC,
                _ => return Err(()),
            };
            put_byte(dst, &mut out, orig)?;
        } else {
            put_byte(dst, &mut out, b)?;
        }
    }
}

fn cobs_encode_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    if dst.is_empty() {
        return Err(());
    }
    let mut out = 1usize;
    dst[0] = 0;
    let mut code_idx = 0usize;
    let mut code: u8 = 1;
    for &b in src {
        if b == 0 {
            dst[code_idx] = code;
            if out >= dst.len() {
                return Err(());
            }
            code_idx = out;
            dst[out] = 0;
            out += 1;
            code = 1;
        } else {
            if out >= dst.len() {
                return Err(());
            }
            dst[out] = b;
            out += 1;
            code += 1;
            if code == 0xFF {
                dst[code_idx] = code;
                if out >= dst.len() {
                    return Err(());
                }
                code_idx = out;
                dst[out] = 0;
                out += 1;
                code = 1;
            }
        }
    }
    dst[code_idx] = code;
    Ok(out)
}

fn cobs_decode_into(src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    let mut out = 0usize;
    let mut i = 0usize;
    while i < src.len() {
        let c = src[i];
        i += 1;
        if c == 0 {
            return Err(());
        }
        let n = (c - 1) as usize;
        if i + n > src.len() {
            return Err(());
        }
        for _ in 0..n {
            let b = src[i];
            i += 1;
            if b == 0 {
                return Err(());
            }
            put_byte(dst, &mut out, b)?;
        }
        // Code 0xFF is a full 254-byte block split, not a zero boundary.
        if i < src.len() && c != 0xFF {
            put_byte(dst, &mut out, 0)?;
        }
    }
    Ok(out)
}

fn stuff_encode_into(mode: u32, src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    match mode {
        MODE_BIT => bit_stuff_into(src, dst),
        MODE_CAN => can_stuff_into(src, dst),
        MODE_CHAR => char_stuff_into(src, dst),
        MODE_BYTE => byte_stuff_into(src, dst),
        MODE_SLIP => slip_stuff_into(src, dst),
        MODE_COBS => cobs_encode_into(src, dst),
        _ => Err(()),
    }
}

fn stuff_decode_into(mode: u32, src: &[u8], dst: &mut [u8]) -> Result<usize, ()> {
    match mode {
        MODE_BIT => bit_destuff_into(src, dst),
        MODE_CAN => can_destuff_into(src, dst),
        MODE_CHAR => char_destuff_into(src, dst),
        MODE_BYTE => byte_destuff_into(src, dst),
        MODE_SLIP => slip_destuff_into(src, dst),
        MODE_COBS => cobs_decode_into(src, dst),
        _ => Err(()),
    }
}

#[no_mangle]
pub extern "C" fn stuff_in_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        STUFF_IN.as_mut_ptr()
    }
}

#[no_mangle]
pub extern "C" fn stuff_out_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        STUFF_OUT.as_mut_ptr()
    }
}

#[no_mangle]
pub extern "C" fn stuff_dec_ptr() -> *mut u8 {
    #[allow(static_mut_refs)]
    unsafe {
        STUFF_DEC.as_mut_ptr()
    }
}

/// Encodes STUFF_IN[..len] into STUFF_OUT; returns output length or u32::MAX.
#[no_mangle]
pub extern "C" fn stuff_encode(mode: u32, len: u32) -> u32 {
    let n = len as usize;
    if n > STUFF_IN_CAP {
        return u32::MAX;
    }
    #[allow(static_mut_refs)]
    unsafe {
        let src = &STUFF_IN[..n];
        match stuff_encode_into(mode, src, &mut STUFF_OUT) {
            Ok(out) => out as u32,
            Err(_) => u32::MAX,
        }
    }
}

/// Decodes STUFF_OUT[..len] into STUFF_DEC; returns decoded length or u32::MAX.
#[no_mangle]
pub extern "C" fn stuff_decode(mode: u32, len: u32) -> u32 {
    let n = len as usize;
    if n > STUFF_OUT_CAP {
        return u32::MAX;
    }
    #[allow(static_mut_refs)]
    unsafe {
        let src = &STUFF_OUT[..n];
        match stuff_decode_into(mode, src, &mut STUFF_DEC) {
            Ok(out) => out as u32,
            Err(_) => u32::MAX,
        }
    }
}

/// Runs `rounds` encode + FNV + destuff-verify loops on STUFF_IN[..len].
/// Returns the FNV-1a 32 checksum over every encoded output, or 0 on error.
#[no_mangle]
pub extern "C" fn stuff_bench(mode: u32, len: u32, rounds: u32) -> u32 {
    let n = len as usize;
    if n > STUFF_IN_CAP {
        return 0;
    }
    #[allow(static_mut_refs)]
    unsafe {
        let input = &STUFF_IN[..n];
        let mut h: u32 = 2166136261;
        for _ in 0..rounds {
            let out_n = match stuff_encode_into(mode, input, &mut STUFF_OUT) {
                Ok(v) => v,
                Err(_) => return 0,
            };
            for &b in &STUFF_OUT[..out_n] {
                h ^= u32::from(b);
                h = h.wrapping_mul(16777619);
            }
            let dec_n = match stuff_decode_into(mode, &STUFF_OUT[..out_n], &mut STUFF_DEC) {
                Ok(v) => v,
                Err(_) => return 0,
            };
            if dec_n != input.len() || &STUFF_DEC[..dec_n] != input {
                return 0;
            }
        }
        h
    }
}

// ---------------------------------------------------------------------------
// Flocking simulation (boids) — preview-pane demo, std only.
// World 0..100 x 0..100, Jacobi velocity update, soft boundaries.
// ---------------------------------------------------------------------------
#[derive(Clone, Copy, Debug)]
struct Boid {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
}
static mut BOIDS: Vec<Boid> = Vec::new();
static mut BOID_RNG: Option<Rng> = None;
static mut MOUSE: (f32, f32, f32) = (50.0, 50.0, 0.0);

fn publish_boids() -> u32 {
    #[allow(static_mut_refs)]
    let json = unsafe {
        let cells: Vec<String> = BOIDS
            .iter()
            .map(|b| format!("[{:.1},{:.1}]", b.x, b.y))
            .collect();
        format!(
            "{{\"boids\":[{}],\"count\":{}}}",
            cells.join(","),
            BOIDS.len()
        )
    };
    publish(&json);
    json.len().min(16384) as u32
}

#[no_mangle]
pub extern "C" fn boids_new(seed_lo: u32, seed_hi: u32, count: u32) -> u32 {
    let mut rng = Rng::new((seed_lo as u64) | ((seed_hi as u64) << 32));
    let n = count.clamp(40, 600) as usize;
    let mut flock = Vec::with_capacity(n);
    for _ in 0..n {
        let ang = (rng.below(6283) as f32) / 1000.0;
        let sp = 8.0 + rng.below(9) as f32;
        flock.push(Boid {
            x: 8.0 + rng.below(84) as f32,
            y: 8.0 + rng.below(84) as f32,
            vx: ang.cos() * sp,
            vy: ang.sin() * sp,
        });
    }
    #[allow(static_mut_refs)]
    unsafe {
        BOIDS = flock;
        BOID_RNG = Some(rng);
        MOUSE = (50.0, 50.0, 0.0);
    }
    publish_boids()
}

#[no_mangle]
pub extern "C" fn boids_mouse(x: f32, y: f32, strength: f32) {
    #[allow(static_mut_refs)]
    unsafe {
        MOUSE = (x, y, strength.clamp(0.0, 1.6));
    }
}

fn steer_toward(ax: &mut f32, ay: &mut f32, dx: f32, dy: f32, vx: f32, vy: f32, weight: f32) {
    let len = (dx * dx + dy * dy).sqrt();
    if len < 0.001 {
        return;
    }
    let sx = dx / len * 14.0 - vx;
    let sy = dy / len * 14.0 - vy;
    let sl = (sx * sx + sy * sy).sqrt();
    let cap = 35.0f32;
    let f = if sl > cap { cap / sl } else { 1.0 };
    *ax += sx * f * weight;
    *ay += sy * f * weight;
}

fn boids_step_once(h: f32) {
    #[allow(static_mut_refs)]
    let (n, mouse) = unsafe { (BOIDS.len(), MOUSE) };
    if n == 0 {
        return;
    }
    let mut next_v: Vec<(f32, f32)> = Vec::with_capacity(n);
    #[allow(static_mut_refs)]
    let snapshot = unsafe { BOIDS.clone() };
    let mut rng_opt = unsafe { BOID_RNG.as_mut() };
    for i in 0..n {
        let b = snapshot[i];
        let (mut sx, mut sy) = (0.0f32, 0.0f32);
        let (mut avx, mut avy) = (0.0f32, 0.0f32);
        let (mut apx, mut apy) = (0.0f32, 0.0f32);
        let mut neighbours = 0usize;
        for j in 0..n {
            if j == i {
                continue;
            }
            let o = snapshot[j];
            let dx = b.x - o.x;
            let dy = b.y - o.y;
            let d2 = dx * dx + dy * dy;
            if d2 < 64.0 {
                neighbours += 1;
                avx += o.vx;
                avy += o.vy;
                apx += o.x;
                apy += o.y;
                if d2 < 4.84 {
                    let w = 1.0 / d2.max(0.1);
                    sx += dx * w;
                    sy += dy * w;
                }
            }
        }
        let (mut ax, mut ay) = (0.0f32, 0.0f32);
        if neighbours > 0 {
            steer_toward(&mut ax, &mut ay, sx, sy, b.vx, b.vy, 1.8);
            let inv = 1.0 / neighbours as f32;
            steer_toward(&mut ax, &mut ay, avx * inv, avy * inv, b.vx, b.vy, 1.2);
            steer_toward(
                &mut ax,
                &mut ay,
                apx * inv - b.x,
                apy * inv - b.y,
                b.vx,
                b.vy,
                2.2,
            );
        }
        if let Some(rng) = rng_opt.as_deref_mut() {
            ax += ((rng.below(1000) as f32) / 1000.0 - 0.5) * 3.0;
            ay += ((rng.below(1000) as f32) / 1000.0 - 0.5) * 3.0;
        }
        // soft boundary steering (quadratic ramp within 12 units)
        let m = 12.0f32;
        if b.x < m {
            ax += 30.0 * (1.0 - b.x / m).powi(2);
        }
        if b.x > 100.0 - m {
            ax -= 30.0 * (1.0 - (100.0 - b.x) / m).powi(2);
        }
        if b.y < m {
            ay += 30.0 * (1.0 - b.y / m).powi(2);
        }
        if b.y > 100.0 - m {
            ay -= 30.0 * (1.0 - (100.0 - b.y) / m).powi(2);
        }
        // pointer attractor with tangential swirl
        if mouse.2 > 0.0 {
            let dx = mouse.0 - b.x;
            let dy = mouse.1 - b.y;
            let d = (dx * dx + dy * dy).sqrt();
            if d > 0.5 && d < 28.0 {
                let fall = (1.0 - d / 28.0).powi(2) * 55.0 * mouse.2;
                ax += dx / d * fall + (-dy / d) * fall * 0.35;
                ay += dy / d * fall + (dx / d) * fall * 0.35;
            }
        }
        let mut nvx = b.vx + ax * h;
        let mut nvy = b.vy + ay * h;
        let sp = (nvx * nvx + nvy * nvy).sqrt();
        if sp < 8.0 && sp > 0.001 {
            nvx *= 8.0 / sp;
            nvy *= 8.0 / sp;
        } else if sp >= 20.0 {
            nvx *= 20.0 / sp;
            nvy *= 20.0 / sp;
        }
        next_v.push((nvx, nvy));
    }
    #[allow(static_mut_refs)]
    unsafe {
        for (i, b) in BOIDS.iter_mut().enumerate() {
            b.vx = next_v[i].0;
            b.vy = next_v[i].1;
            b.x += b.vx * h;
            b.y += b.vy * h;
        }
    }
}

#[no_mangle]
pub extern "C" fn boids_step(dt_ms: f32) -> u32 {
    let dt = (dt_ms / 1000.0).min(0.05);
    if dt > 0.0 {
        boids_step_once(dt / 2.0);
        boids_step_once(dt / 2.0);
    }
    publish_boids()
}

// ---------------------------------------------------------------------------
// Tools lab: JSON validate/pretty/minify, Base64 codec, CSV -> JSON.
// All parsing is hand-written std-only Rust; JS only copies bytes in/out.
// ---------------------------------------------------------------------------
static mut B64_ERR: usize = 0;

const B64_ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

pub fn b64_encode_into(src: &[u8], dst: &mut [u8]) -> usize {
    let mut written = 0usize;
    for chunk in src.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        let idx = [
            (n >> 18) & 63,
            (n >> 12) & 63,
            if chunk.len() > 1 { (n >> 6) & 63 } else { 64 },
            if chunk.len() > 2 { n & 63 } else { 64 },
        ];
        for v in idx {
            if written >= dst.len() {
                return written;
            }
            dst[written] = if v == 64 {
                b'='
            } else {
                B64_ALPHABET[v as usize]
            };
            written += 1;
        }
    }
    written
}

fn b64_val(c: u8) -> Option<u32> {
    match c {
        b'A'..=b'Z' => Some((c - b'A') as u32),
        b'a'..=b'z' => Some((c - b'a' + 26) as u32),
        b'0'..=b'9' => Some((c - b'0' + 52) as u32),
        b'+' => Some(62),
        b'/' => Some(63),
        _ => None,
    }
}

pub fn b64_decode_into(src: &[u8], dst: &mut [u8]) -> Result<usize, usize> {
    let mut written = 0usize;
    for (ci, chunk) in src.chunks(4).enumerate() {
        let base = ci * 4;
        if chunk.len() == 1 {
            return Err(base);
        }
        let mut vals = [0u32; 4];
        let mut pad = 0usize;
        for (i, &c) in chunk.iter().enumerate() {
            if c == b'=' {
                pad += 1;
                vals[i] = 0;
            } else if pad > 0 {
                return Err(base + i);
            } else {
                match b64_val(c) {
                    Some(v) => vals[i] = v,
                    None => return Err(base + i),
                }
            }
        }
        if pad > 2 {
            return Err(base + 4 - pad);
        }
        let n = (vals[0] << 18) | (vals[1] << 12) | (vals[2] << 6) | vals[3];
        let bytes = [
            ((n >> 16) & 255) as u8,
            ((n >> 8) & 255) as u8,
            (n & 255) as u8,
        ];
        let emit = match (chunk.len(), pad) {
            (2, 0) => 1,
            (3, 0) => 2,
            (4, 0) => 3,
            (4, 1) => 2,
            (4, 2) => 1,
            _ => return Err(base),
        };
        for &b in &bytes[..emit] {
            if written >= dst.len() {
                return Ok(written);
            }
            dst[written] = b;
            written += 1;
        }
    }
    Ok(written)
}

#[no_mangle]
pub extern "C" fn b64_error_pos() -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        B64_ERR as u32
    }
}

#[no_mangle]
pub extern "C" fn b64_encode(text_len: u32) -> u32 {
    #[allow(static_mut_refs)]
    let (src, dst) = unsafe {
        (
            std::slice::from_raw_parts(TEXT_BUF.as_ptr(), text_len as usize),
            std::slice::from_raw_parts_mut(RLE_BUF.as_mut_ptr(), RLE_BUF.len()),
        )
    };
    b64_encode_into(src, dst) as u32
}

#[no_mangle]
pub extern "C" fn b64_decode(text_len: u32) -> i32 {
    #[allow(static_mut_refs)]
    let (src, dst) = unsafe {
        (
            std::slice::from_raw_parts(TEXT_BUF.as_ptr(), text_len as usize),
            std::slice::from_raw_parts_mut(IMG_BUF.as_mut_ptr(), IMG_BUF.len()),
        )
    };
    match b64_decode_into(src, dst) {
        Ok(n) => n as i32,
        Err(p) => {
            #[allow(static_mut_refs)]
            unsafe {
                B64_ERR = p;
            }
            -1
        }
    }
}

// ---- JSON -------------------------------------------------------------------
struct JParser<'a> {
    b: &'a [u8],
    i: usize,
}
type JResult<T> = Result<T, (usize, String)>;

impl<'a> JParser<'a> {
    fn ws(&mut self) {
        while self.i < self.b.len() && matches!(self.b[self.i], b' ' | b'\n' | b'\t' | b'\r') {
            self.i += 1;
        }
    }
    fn peek(&self) -> Option<u8> {
        self.b.get(self.i).copied()
    }
    fn expect(&mut self, c: u8) -> JResult<()> {
        if self.peek() == Some(c) {
            self.i += 1;
            Ok(())
        } else {
            Err((self.i, format!("expected '{}'", c as char)))
        }
    }
    fn string_raw(&mut self, out: &mut String) -> JResult<()> {
        let start = self.i;
        if self.peek() != Some(b'"') {
            return Err((self.i, "expected string".into()));
        }
        self.i += 1;
        while let Some(c) = self.peek() {
            match c {
                b'"' => {
                    self.i += 1;
                    out.push_str(std::str::from_utf8(&self.b[start..self.i]).unwrap_or(""));
                    return Ok(());
                }
                b'\\' => {
                    self.i += 1;
                    match self.peek() {
                        Some(b'"' | b'\\' | b'/' | b'b' | b'f' | b'n' | b'r' | b't') => self.i += 1,
                        Some(b'u') => {
                            self.i += 1;
                            for _ in 0..4 {
                                match self.peek() {
                                    Some(d) if d.is_ascii_hexdigit() => self.i += 1,
                                    _ => return Err((self.i, "bad \\u escape".into())),
                                }
                            }
                        }
                        _ => return Err((self.i, "bad escape".into())),
                    }
                }
                0x00..=0x1F => return Err((self.i, "control character in string".into())),
                _ => self.i += 1,
            }
        }
        Err((start, "unterminated string".into()))
    }
    fn number(&mut self, out: &mut String) -> JResult<()> {
        let start = self.i;
        if self.peek() == Some(b'-') {
            self.i += 1;
        }
        match self.peek() {
            Some(b'0') => self.i += 1,
            Some(b'1'..=b'9') => {
                while matches!(self.peek(), Some(b'0'..=b'9')) {
                    self.i += 1;
                }
            }
            _ => return Err((self.i, "bad number".into())),
        }
        if self.peek() == Some(b'.') {
            self.i += 1;
            if !matches!(self.peek(), Some(b'0'..=b'9')) {
                return Err((self.i, "bad fraction".into()));
            }
            while matches!(self.peek(), Some(b'0'..=b'9')) {
                self.i += 1;
            }
        }
        if matches!(self.peek(), Some(b'e') | Some(b'E')) {
            self.i += 1;
            if matches!(self.peek(), Some(b'+') | Some(b'-')) {
                self.i += 1;
            }
            if !matches!(self.peek(), Some(b'0'..=b'9')) {
                return Err((self.i, "bad exponent".into()));
            }
            while matches!(self.peek(), Some(b'0'..=b'9')) {
                self.i += 1;
            }
        }
        out.push_str(std::str::from_utf8(&self.b[start..self.i]).unwrap_or(""));
        Ok(())
    }
    fn literal(&mut self, lit: &str, out: &mut String) -> JResult<()> {
        if self.b[self.i..].starts_with(lit.as_bytes()) {
            self.i += lit.len();
            out.push_str(lit);
            Ok(())
        } else {
            Err((self.i, format!("expected {lit}")))
        }
    }
    fn indent(&self, out: &mut String, pretty: bool, depth: usize) {
        if pretty {
            out.push('\n');
            out.push_str(&"  ".repeat(depth));
        }
    }
    fn value(&mut self, out: &mut String, pretty: bool, depth: usize) -> JResult<()> {
        if depth > 200 {
            return Err((self.i, "nesting too deep".into()));
        }
        self.ws();
        match self.peek() {
            Some(b'{') => {
                self.i += 1;
                out.push('{');
                self.ws();
                if self.peek() == Some(b'}') {
                    self.i += 1;
                    out.push('}');
                    return Ok(());
                }
                loop {
                    self.indent(out, pretty, depth + 1);
                    self.string_raw(out)?;
                    self.ws();
                    self.expect(b':')?;
                    out.push(':');
                    if pretty {
                        out.push(' ');
                    }
                    self.value(out, pretty, depth + 1)?;
                    self.ws();
                    match self.peek() {
                        Some(b',') => {
                            self.i += 1;
                            out.push(',');
                        }
                        Some(b'}') => {
                            self.i += 1;
                            self.indent(out, pretty, depth);
                            out.push('}');
                            break;
                        }
                        _ => return Err((self.i, "expected ',' or '}'".into())),
                    }
                }
                Ok(())
            }
            Some(b'[') => {
                self.i += 1;
                out.push('[');
                self.ws();
                if self.peek() == Some(b']') {
                    self.i += 1;
                    out.push(']');
                    return Ok(());
                }
                loop {
                    self.indent(out, pretty, depth + 1);
                    self.value(out, pretty, depth + 1)?;
                    self.ws();
                    match self.peek() {
                        Some(b',') => {
                            self.i += 1;
                            out.push(',');
                        }
                        Some(b']') => {
                            self.i += 1;
                            self.indent(out, pretty, depth);
                            out.push(']');
                            break;
                        }
                        _ => return Err((self.i, "expected ',' or ']'".into())),
                    }
                }
                Ok(())
            }
            Some(b'"') => self.string_raw(out),
            Some(b't') => self.literal("true", out),
            Some(b'f') => self.literal("false", out),
            Some(b'n') => self.literal("null", out),
            Some(b'-') | Some(b'0'..=b'9') => self.number(out),
            _ => Err((self.i, "unexpected character".into())),
        }
    }
}

pub fn json_transform(text: &str, pretty: bool) -> Result<String, (usize, String)> {
    let mut p = JParser {
        b: text.as_bytes(),
        i: 0,
    };
    let mut out = String::new();
    p.value(&mut out, pretty, 0)?;
    p.ws();
    if p.i < p.b.len() {
        return Err((p.i, "trailing characters after value".into()));
    }
    Ok(out)
}

// ---- CSV -> JSON -------------------------------------------------------------
pub fn csv_to_json(text: &str) -> Result<String, String> {
    let chars: Vec<char> = text.chars().collect();
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut in_q = false;
    let mut i = 0usize;
    while i < chars.len() {
        let c = chars[i];
        if in_q {
            if c == '"' {
                if i + 1 < chars.len() && chars[i + 1] == '"' {
                    field.push('"');
                    i += 2;
                } else {
                    in_q = false;
                    i += 1;
                }
            } else {
                field.push(c);
                i += 1;
            }
        } else if c == '"' && field.is_empty() {
            in_q = true;
            i += 1;
        } else if c == ',' {
            row.push(std::mem::take(&mut field));
            i += 1;
        } else if c == '\r' {
            i += 1;
        } else if c == '\n' {
            row.push(std::mem::take(&mut field));
            rows.push(std::mem::take(&mut row));
            i += 1;
        } else {
            field.push(c);
            i += 1;
        }
    }
    if in_q {
        return Err("unterminated quoted field".into());
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        rows.push(row);
    }
    if rows.is_empty() {
        return Ok("[]".into());
    }
    let headers = rows[0].clone();
    for (idx, h) in headers.iter().enumerate() {
        if h.is_empty() {
            return Err(format!("empty header at column {}", idx + 1));
        }
        if headers[..idx].contains(h) {
            return Err(format!("duplicate header '{h}'"));
        }
    }
    let mut objects: Vec<String> = Vec::new();
    for (ri, r) in rows.iter().enumerate().skip(1) {
        if r.len() != headers.len() {
            return Err(format!(
                "record {} has {} fields, expected {}",
                ri + 1,
                r.len(),
                headers.len()
            ));
        }
        let entries: Vec<String> = headers
            .iter()
            .zip(r.iter())
            .map(|(h, v)| format!("\"{}\": \"{}\"", escape(h), escape(v)))
            .collect();
        objects.push(format!("  {{\n    {}\n  }}", entries.join(",\n    ")));
    }
    if objects.is_empty() {
        Ok("[]".into())
    } else {
        Ok(format!("[\n{}\n]", objects.join(",\n")))
    }
}

fn publish_tool_result(ok: bool, output: &str, error: &str, pos: usize) -> u32 {
    let payload = if ok {
        format!("{{\"ok\":true,\"output\":\"{}\"}}", escape(output))
    } else {
        format!(
            "{{\"ok\":false,\"error\":\"{}\",\"pos\":{}}}",
            escape(error),
            pos
        )
    };
    publish(&payload);
    payload.len().min(16384) as u32
}

#[no_mangle]
pub extern "C" fn json_tool(ptr: u32, len: u32, mode: u32) -> u32 {
    let bytes = unsafe { std::slice::from_raw_parts(ptr as *const u8, len as usize) };
    let text = String::from_utf8_lossy(bytes).into_owned();
    match json_transform(&text, mode == 0) {
        Ok(out) => publish_tool_result(true, &out, "", 0),
        Err((pos, msg)) => publish_tool_result(false, "", &msg, pos),
    }
}

#[no_mangle]
pub extern "C" fn csv_tool(ptr: u32, len: u32) -> u32 {
    let bytes = unsafe { std::slice::from_raw_parts(ptr as *const u8, len as usize) };
    let text = String::from_utf8_lossy(bytes).into_owned();
    match csv_to_json(&text) {
        Ok(out) => publish_tool_result(true, &out, "", 0),
        Err(msg) => publish_tool_result(false, "", &msg, 0),
    }
}

// ---------------------------------------------------------------------------
// 3D raycaster maze — per-column DDA over a 16x16 grid, RGBA frame in IMG_BUF.
// Keys bits: 1 fwd, 2 back, 4 turn-left, 8 turn-right. Mouse dx accumulates.
// ---------------------------------------------------------------------------
const MAP_STR: [&str; 16] = [
    "################",
    "#......#.......#",
    "#.####.#.#####.#",
    "#.#..#...#...#.#",
    "#.##.#####.#.#.#",
    "#....#.....#.#.#",
    "#.####.###.#.#.#",
    "#.S....#.#.#...#",
    "#.#.####.#.#####",
    "#.#....#.#.....#",
    "#.#######.####.#",
    "#........#.....E",
    "#.########.###.#",
    "#.#......#.#...#",
    "#.#.####.#.###.#",
    "################",
];
const MW: usize = 480;
const MH: usize = 320;
static mut PLAYER: (f32, f32, f32) = (2.5, 7.5, 0.0); // x, y, angle

fn maze_blocked(x: f32, y: f32) -> bool {
    let r = 0.2f32;
    for (cx, cy) in [
        (x - r, y - r),
        (x + r, y - r),
        (x - r, y + r),
        (x + r, y + r),
    ] {
        if cx < 0.0 || cy < 0.0 || cx >= 16.0 || cy >= 16.0 {
            return true;
        }
        if MAP_STR[cy as usize].as_bytes()[cx as usize] == b'#' {
            return true;
        }
    }
    false
}

fn maze_publish_state() {
    let (px, py, a) = unsafe { PLAYER };
    publish(&format!("{{\"px\":{px:.2},\"py\":{py:.2},\"a\":{a:.3}}}"));
}

fn maze_render_into(buf: &mut [u8]) {
    // ceiling / floor gradients
    for y in 0..MH {
        let (r, g, b) = if y < MH / 2 {
            let t = y as f32 / (MH / 2) as f32;
            (
                (255.0 - 30.0 * t) as u8,
                (232.0 - 40.0 * t) as u8,
                (208.0 - 30.0 * t) as u8,
            )
        } else {
            let t = (y - MH / 2) as f32 / (MH / 2) as f32;
            (
                (214.0 - 92.0 * t) as u8,
                (164.0 - 80.0 * t) as u8,
                (110.0 - 66.0 * t) as u8,
            )
        };
        for x in 0..MW {
            let i = (y * MW + x) * 4;
            buf[i] = r;
            buf[i + 1] = g;
            buf[i + 2] = b;
            buf[i + 3] = 255;
        }
    }
    let (px, py, ang) = unsafe { PLAYER };
    let dirx = ang.cos();
    let diry = ang.sin();
    let planex = -diry * 0.66;
    let planey = dirx * 0.66;
    for x in 0..MW {
        let cam = 2.0 * x as f32 / MW as f32 - 1.0;
        let rdx = dirx + planex * cam;
        let rdy = diry + planey * cam;
        let mut mapx = px as i32;
        let mut mapy = py as i32;
        let ddx = if rdx.abs() < 1e-6 {
            1e30
        } else {
            (1.0 / rdx).abs()
        };
        let ddy = if rdy.abs() < 1e-6 {
            1e30
        } else {
            (1.0 / rdy).abs()
        };
        let (stepx, sdx) = if rdx < 0.0 {
            (-1i32, (px - mapx as f32) * ddx)
        } else {
            (1i32, (mapx as f32 + 1.0 - px) * ddx)
        };
        let (stepy, sdy) = if rdy < 0.0 {
            (-1i32, (py - mapy as f32) * ddy)
        } else {
            (1i32, (mapy as f32 + 1.0 - py) * ddy)
        };
        let (mut sdx, mut sdy) = (sdx, sdy);
        let mut side = 0i32;
        for _ in 0..64 {
            if sdx < sdy {
                sdx += ddx;
                mapx += stepx;
                side = 0;
            } else {
                sdy += ddy;
                mapy += stepy;
                side = 1;
            }
            if mapx < 0 || mapy < 0 || mapx >= 16 || mapy >= 16 {
                break;
            }
            if MAP_STR[mapy as usize].as_bytes()[mapx as usize] == b'#' {
                break;
            }
        }
        let perp = if side == 0 {
            (sdx - ddx).max(0.0001)
        } else {
            (sdy - ddy).max(0.0001)
        };
        let wallx = if side == 0 {
            py + perp * rdy
        } else {
            px + perp * rdx
        };
        let frac = wallx - wallx.floor();
        let line = (MH as f32 / perp).min(MH as f32 * 2.0);
        let top = (((MH as f32 - line) / 2.0).max(0.0)) as i32;
        let bottom = (((MH as f32 + line) / 2.0).min(MH as f32)) as i32;
        let checker = if (mapx + mapy) & 1 == 0 { 1.0 } else { 0.82 };
        let stripe = if (frac * 8.0) as i32 % 2 == 0 {
            1.0
        } else {
            0.86
        };
        let fog = 1.0 / (1.0 + perp * 0.07);
        let side_f = if side == 1 { 0.76 } else { 1.0 };
        let shade = (checker * stripe * fog * side_f).min(1.0);
        let (br, bg, bb) = if side == 0 {
            (216.0f32, 84.0f32, 20.0f32)
        } else {
            (146.0f32, 46.0f32, 10.0f32)
        };
        let (r, g, b) = ((br * shade) as u8, (bg * shade) as u8, (bb * shade) as u8);
        for y in top..bottom {
            let i = (y as usize * MW + x) * 4;
            buf[i] = r;
            buf[i + 1] = g;
            buf[i + 2] = b;
            buf[i + 3] = 255;
        }
    }
}

#[no_mangle]
pub extern "C" fn maze_new() -> u32 {
    for (row, line) in MAP_STR.iter().enumerate() {
        if let Some(col) = line.find('S') {
            unsafe {
                PLAYER = (col as f32 + 0.5, row as f32 + 0.5, 0.0);
            }
            break;
        }
    }
    maze_publish_state();
    let map_joined = MAP_STR.join("/");
    publish(&format!(
        "{{\"map\":\"{}\",\"px\":{:.2},\"py\":{:.2},\"a\":0.0}}",
        map_joined,
        unsafe { PLAYER }.0,
        unsafe { PLAYER }.1
    ));
    0
}

#[no_mangle]
pub extern "C" fn maze_step(dt_ms: f32, keys: u32, mouse_dx: f32) -> u32 {
    let dt = (dt_ms / 1000.0).clamp(0.0, 0.033);
    unsafe {
        let (mut px, mut py, mut ang) = PLAYER;
        if keys & 4 != 0 {
            ang -= 2.5 * dt;
        }
        if keys & 8 != 0 {
            ang += 2.5 * dt;
        }
        ang += mouse_dx * 0.0028;
        let speed = 3.2 * dt;
        let (dx, dy) = (ang.cos(), ang.sin());
        let mut mx = 0.0f32;
        let mut my = 0.0f32;
        if keys & 1 != 0 {
            mx += dx * speed;
            my += dy * speed;
        }
        if keys & 2 != 0 {
            mx -= dx * speed;
            my -= dy * speed;
        }
        if !maze_blocked(px + mx, py) {
            px += mx;
        }
        if !maze_blocked(px, py + my) {
            py += my;
        }
        PLAYER = (px, py, ang);
    }
    // render into IMG_BUF
    #[allow(static_mut_refs)]
    let checksum = unsafe {
        let buf = std::slice::from_raw_parts_mut(IMG_BUF.as_mut_ptr(), MW * MH * 4);
        maze_render_into(buf);
        buf.iter().fold(0u32, |acc, &b| acc.wrapping_add(b as u32))
    };
    maze_publish_state();
    checksum
}

// ---------------------------------------------------------------------------
// Mandelbrot explorer — escape-time loop into IMG_BUF, on demand only.
// ---------------------------------------------------------------------------
static mut VIEW_CX: f64 = -0.6;
static mut VIEW_CY: f64 = 0.0;
static mut VIEW_SPAN: f64 = 3.2;

pub fn mandel_escape(cx0: f64, cy0: f64, max: u32) -> (u32, f64) {
    let (mut x, mut y) = (0.0f64, 0.0f64);
    for n in 0..max {
        let x2 = x * x;
        let y2 = y * y;
        let m = x2 + y2;
        if m > 4.0 {
            let nu = n as f64 + 1.0 - (0.5 * m.ln()).ln() / std::f64::consts::LN_2;
            return (n, nu.clamp(0.0, max as f64));
        }
        y = 2.0 * x * y + cy0;
        x = x2 - y2 + cx0;
    }
    (max, f64::INFINITY)
}

fn mandel_palette(t: f64) -> (u8, u8, u8) {
    let stops: [(f64, (u8, u8, u8)); 4] = [
        (0.0, (18, 122, 110)),
        (0.4, (243, 229, 195)),
        (0.75, (230, 126, 34)),
        (1.0, (179, 58, 31)),
    ];
    let t = t.clamp(0.0, 1.0);
    for w in stops.windows(2) {
        let (t0, c0) = w[0];
        let (t1, c1) = w[1];
        if t <= t1 {
            let f = if t1 > t0 { (t - t0) / (t1 - t0) } else { 0.0 };
            let mix = |a: u8, b: u8| (a as f64 + (b as f64 - a as f64) * f).round() as u8;
            return (mix(c0.0, c1.0), mix(c0.1, c1.1), mix(c0.2, c1.2));
        }
    }
    (179, 58, 31)
}

#[no_mangle]
pub extern "C" fn mandel_new() -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        VIEW_CX = -0.6;
        VIEW_CY = 0.0;
        VIEW_SPAN = 3.2;
    }
    0
}

#[no_mangle]
pub extern "C" fn mandel_reset() -> u32 {
    mandel_new()
}

#[no_mangle]
pub extern "C" fn mandel_span() -> f64 {
    #[allow(static_mut_refs)]
    unsafe {
        VIEW_SPAN
    }
}

#[no_mangle]
pub extern "C" fn mandel_render(w: u32, h: u32, iters: u32) -> u32 {
    let max = iters.clamp(16, 2000);
    #[allow(static_mut_refs)]
    let (cx, cy, span) = unsafe { (VIEW_CX, VIEW_CY, VIEW_SPAN) };
    let wf = w as f64;
    let hf = h as f64;
    #[allow(static_mut_refs)]
    let buf = unsafe { std::slice::from_raw_parts_mut(IMG_BUF.as_mut_ptr(), (w * h * 4) as usize) };
    for py in 0..h {
        for px in 0..w {
            let ccx = cx + (px as f64 + 0.5 - wf / 2.0) * span / wf;
            let ccy = cy - (py as f64 + 0.5 - hf / 2.0) * span / wf;
            let (n, nu) = mandel_escape(ccx, ccy, max);
            let i = ((py * w + px) * 4) as usize;
            if n >= max {
                buf[i] = 11;
                buf[i + 1] = 14;
                buf[i + 2] = 24;
            } else {
                let t = (nu / max as f64).sqrt();
                let (r, g, b) = mandel_palette(t);
                buf[i] = r;
                buf[i + 1] = g;
                buf[i + 2] = b;
            }
            buf[i + 3] = 255;
        }
    }
    buf.iter().fold(0u32, |acc, &b| acc.wrapping_add(b as u32))
}

#[no_mangle]
pub extern "C" fn mandel_zoom_at(px: f64, py: f64, w: f64, h: f64, factor: f64) -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        let s = VIEW_SPAN / w;
        let ax = VIEW_CX + (px + 0.5 - w / 2.0) * s;
        let ay = VIEW_CY - (py + 0.5 - h / 2.0) * s;
        let ns = (VIEW_SPAN * factor).clamp(1e-12, 4.0);
        let f = ns / VIEW_SPAN;
        VIEW_CX = ax - (ax - VIEW_CX) * f;
        VIEW_CY = ay - (ay - VIEW_CY) * f;
        VIEW_SPAN = ns;
    }
    0
}

// ---------------------------------------------------------------------------
// N-body gravity sandbox — pairwise Newtonian gravity (softened), Jacobi
// velocity update. World is 100 x 69.23 units (matches the 520x360 canvas
// at a uniform 5.2 px/unit, so orbits stay circular on screen).
// ---------------------------------------------------------------------------
const NB_W: f32 = 100.0;
const NB_H: f32 = 69.23;
const NB_G: f32 = 6.0;

#[derive(Clone, Copy)]
struct Body {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    m: f32,
}
static mut NB_BODIES: Vec<Body> = Vec::new();

fn publish_nbody() -> u32 {
    #[allow(static_mut_refs)]
    let json = unsafe {
        let cells: Vec<String> = NB_BODIES
            .iter()
            .map(|b| format!("[{:.1},{:.1},{:.1}]", b.x, b.y, b.m))
            .collect();
        format!(
            "{{\"bodies\":[{}],\"count\":{}}}",
            cells.join(","),
            NB_BODIES.len()
        )
    };
    publish(&json);
    json.len().min(16384) as u32
}

#[no_mangle]
pub extern "C" fn nbody_new(seed_lo: u32, seed_hi: u32, count: u32) -> u32 {
    let mut rng = Rng::new((seed_lo as u64) | ((seed_hi as u64) << 32));
    let n = count.clamp(20, 380) as usize;
    let mut bodies: Vec<Body> = Vec::with_capacity(n + 1);
    // Central sun.
    bodies.push(Body {
        x: 50.0,
        y: NB_H / 2.0,
        vx: 0.0,
        vy: 0.0,
        m: 800.0,
    });
    for _ in 0..n {
        let ang = (rng.below(6283) as f32) / 1000.0;
        let rad = 10.0 + rng.below(3200) as f32 / 100.0; // 10..42
        let x = 50.0 + ang.cos() * rad;
        let y = NB_H / 2.0 + ang.sin() * rad * 0.72;
        let speed = (NB_G * 800.0 / rad).sqrt();
        let dir_sign = if rng.below(10) < 8 { 1.0 } else { -1.0 };
        // tangential velocity (counter-clockwise in screen coords)
        let (tx, ty) = (-ang.sin() * dir_sign, ang.cos() * dir_sign);
        bodies.push(Body {
            x,
            y,
            vx: tx * speed * (0.92 + rng.below(16) as f32 / 100.0),
            vy: ty * speed * (0.92 + rng.below(16) as f32 / 100.0),
            m: 1.0 + rng.below(3) as f32,
        });
    }
    #[allow(static_mut_refs)]
    unsafe {
        NB_BODIES = bodies;
    }
    publish_nbody()
}

#[no_mangle]
pub extern "C" fn nbody_spawn(x: f32, y: f32, vx: f32, vy: f32) -> u32 {
    #[allow(static_mut_refs)]
    unsafe {
        if NB_BODIES.len() < 400 {
            NB_BODIES.push(Body {
                x,
                y,
                vx,
                vy,
                m: 1.5,
            });
        }
    }
    publish_nbody()
}

#[no_mangle]
pub extern "C" fn nbody_step(dt_ms: f32) -> u32 {
    let dt = (dt_ms / 1000.0).clamp(0.0, 0.05);
    if dt <= 0.0 {
        return publish_nbody();
    }
    #[allow(static_mut_refs)]
    let snapshot = unsafe { NB_BODIES.clone() };
    let n = snapshot.len();
    let mut acc = vec![(0.0f32, 0.0f32); n];
    for i in 0..n {
        for j in (i + 1)..n {
            let a = snapshot[i];
            let b = snapshot[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let d2 = dx * dx + dy * dy + 2.25; // softening
            let inv = 1.0 / (d2 * d2.sqrt());
            let fa = NB_G * b.m * inv;
            let fb = NB_G * a.m * inv;
            acc[i].0 += dx * fa;
            acc[i].1 += dy * fa;
            acc[j].0 -= dx * fb;
            acc[j].1 -= dy * fb;
        }
    }
    #[allow(static_mut_refs)]
    unsafe {
        for (idx, body) in NB_BODIES.iter_mut().enumerate() {
            body.vx += acc[idx].0 * dt;
            body.vy += acc[idx].1 * dt;
            body.x += body.vx * dt;
            body.y += body.vy * dt;
            // soft containment: gentle pull back if a body escapes far away
            if body.x < -20.0 {
                body.vx += dt * 2.0;
            }
            if body.x > NB_W + 20.0 {
                body.vx -= dt * 2.0;
            }
            if body.y < -20.0 {
                body.vy += dt * 2.0;
            }
            if body.y > NB_H + 20.0 {
                body.vy -= dt * 2.0;
            }
        }
    }
    publish_nbody()
}

fn escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn engine_moves_continuously() {
        let mut e = Engine::new(Rng::new(7));
        e.food = (1.0, 1.0);
        e.step_dt(100.0);
        assert!(e.pos.0 > 9.5 && e.pos.0 < 10.5, "pos={:?}", e.pos);
        assert!(e.sample_body().len() >= 3);
    }

    #[test]
    fn engine_eats_and_grows() {
        let mut e = Engine::new(Rng::new(7));
        e.food = (e.pos.0 + 0.8, e.pos.1);
        e.step_dt(250.0);
        assert_eq!(e.score, 10);
        assert!(e.pending + e.length > 2.2);
    }

    #[test]
    fn engine_reversal_ignored() {
        let mut e = Engine::new(Rng::new(7));
        e.set_dir_code(3); // left = reversal of rightward travel
        assert_eq!(e.target, 0.0);
        e.set_dir_code(2); // down is fine
        assert!(e.target > 1.0);
    }

    #[test]
    fn boids_new_and_step_stay_bounded() {
        boids_new(42, 0, 120);
        for _ in 0..10 {
            boids_step(50.0);
            #[allow(static_mut_refs)]
            let flock = unsafe { &BOIDS };
            assert_eq!(flock.len(), 120);
            for b in flock.iter() {
                assert!(b.x.is_finite() && b.y.is_finite());
                assert!(
                    b.x > -10.0 && b.x < 110.0 && b.y > -10.0 && b.y < 110.0,
                    "escaped: {b:?}"
                );
            }
        }
    }

    #[test]
    fn engine_angle_steering_turns_down() {
        snake_new(7, 0);
        snake_set_angle(std::f32::consts::FRAC_PI_2);
        let y0 = unsafe { GAME.as_ref().unwrap().pos.1 };
        for _ in 0..3 {
            snake_step(50.0);
        }
        let y1 = unsafe { GAME.as_ref().unwrap().pos.1 };
        assert!(y1 > y0 + 0.3, "y {y0} -> {y1}");
    }

    #[test]
    fn b64_known_vector_and_roundtrip() {
        let mut enc = [0u8; 64];
        let n = b64_encode_into(b"Ferris loves Rust", &mut enc);
        assert_eq!(&enc[..n], b"RmVycmlzIGxvdmVzIFJ1c3Q=");
        let mut dec = [0u8; 64];
        let m = b64_decode_into(&enc[..n], &mut dec).unwrap();
        assert_eq!(&dec[..m], b"Ferris loves Rust");
        assert!(b64_decode_into(b"aGVsbG8=", &mut dec).is_ok());
        assert_eq!(b64_decode_into(b"a!b@", &mut dec), Err(1));
    }

    #[test]
    fn json_pretty_minify_and_errors() {
        assert_eq!(
            json_transform("{\"a\":1}", true).unwrap(),
            "{\n  \"a\": 1\n}"
        );
        assert_eq!(
            json_transform("{ \"a\" : [1, 2] }", false).unwrap(),
            "{\"a\":[1,2]}"
        );
        assert!(json_transform("{\"a\":}", true).is_err());
        assert!(json_transform("[1,]", true).is_err());
        assert!(json_transform("{\"a\":1} x", true).is_err());
    }

    #[test]
    fn csv_quotes_and_ragged_rows() {
        let out = csv_to_json("name,note\nAda,\"said \"\"hi\"\"\"\n").unwrap();
        assert!(out.contains("\"name\": \"Ada\""), "{out}");
        assert!(out.contains("said \\\"hi\\\""), "{out}");
        assert!(csv_to_json("a,b\n1\n").is_err());
        assert!(csv_to_json("a,a\n1,2\n").is_err());
        assert!(csv_to_json("a,b\n\"open\n").is_err());
    }

    #[test]
    fn maze_moves_collides_and_renders() {
        maze_new();
        let (x0, _y0, _a0) = unsafe { PLAYER };
        maze_step(100.0, 1, 0.0); // forward
        let (x1, _y1, _a1) = unsafe { PLAYER };
        assert!(x1 > x0, "forward should move +x: {x0} -> {x1}");
        // turn right, then step: heading changes
        maze_step(16.0, 8, 0.0);
        let (_x2, _y2, a2) = unsafe { PLAYER };
        assert!(a2 > 0.03, "turn right should increase angle: {a2}");
        // render checksum deterministic for same pose
        let c1 = maze_step(0.0, 0, 0.0);
        let c2 = maze_step(0.0, 0, 0.0);
        assert_eq!(c1, c2);
        assert_ne!(c1, 0);
    }

    #[test]
    fn maze_exit_is_reachable() {
        let mut start = (0usize, 0usize);
        let mut exit = (0usize, 0usize);
        for (r, row) in MAP_STR.iter().enumerate() {
            for (c, ch) in row.bytes().enumerate() {
                if ch == b'S' {
                    start = (c, r);
                }
                if ch == b'E' {
                    exit = (c, r);
                }
            }
        }
        let mut seen = vec![false; 16 * 16];
        let mut stack = vec![start];
        seen[start.1 * 16 + start.0] = true;
        while let Some((c, r)) = stack.pop() {
            if (c, r) == exit {
                break;
            }
            for (dc, dr) in [(1i32, 0i32), (-1, 0), (0, 1), (0, -1)] {
                let nc = c as i32 + dc;
                let nr = r as i32 + dr;
                if nc < 0 || nr < 0 || nc >= 16 || nr >= 16 {
                    continue;
                }
                let (nc, nr) = (nc as usize, nr as usize);
                if seen[nr * 16 + nc] || MAP_STR[nr].as_bytes()[nc] == b'#' {
                    continue;
                }
                seen[nr * 16 + nc] = true;
                stack.push((nc, nr));
            }
        }
        assert!(
            seen[exit.1 * 16 + exit.0],
            "exit E must be reachable from S"
        );
    }

    #[test]
    fn mandel_known_escapes() {
        assert_eq!(mandel_escape(0.0, 0.0, 120).0, 120);
        assert_eq!(mandel_escape(-2.0, 0.0, 120).0, 120);
        assert_eq!(mandel_escape(1.0, 0.0, 120).0, 3); // 0 -> 1 -> 2 -> 5 escapes
        assert!(mandel_escape(1.0, 0.0, 120).1.is_finite());
        mandel_new();
        let s0 = mandel_span();
        mandel_zoom_at(256.0, 192.0, 512.0, 384.0, 0.5);
        assert!((mandel_span() - s0 * 0.5).abs() < 1e-9);
        let sum = mandel_render(64, 48, 120);
        assert_ne!(sum, 0);
    }

    #[test]
    fn nbody_new_step_spawn() {
        nbody_new(42, 0, 120);
        assert_eq!(unsafe { NB_BODIES.len() }, 121); // sun + 120 planets
        let before = unsafe { NB_BODIES[1] };
        for _ in 0..20 {
            nbody_step(50.0);
        }
        let after = unsafe { NB_BODIES[1] };
        assert!(
            before.x != after.x || before.y != after.y,
            "planet should move"
        );
        assert!(unsafe { NB_BODIES.iter().all(|b| b.x.is_finite() && b.y.is_finite()) });
        nbody_spawn(50.0, 30.0, 1.0, 0.0);
        assert_eq!(unsafe { NB_BODIES.len() }, 122);
    }

    #[test]
    fn fnv1a32_known_vectors() {
        assert_eq!(fnv1a32(b""), 2166136261);
        assert_eq!(fnv1a32(b"Ferris loves Rust"), 1574676245);
    }

    #[test]
    fn grayscale_matches_integer_weights() {
        let mut buf = vec![255u8, 0, 0, 255, 0, 255, 0, 128];
        apply_filter(&mut buf, 2, 1, 1, 0);
        assert_eq!(&buf, &[54u8, 54, 54, 255, 182, 182, 182, 128]);
    }

    #[test]
    fn invert_preserves_alpha() {
        let mut buf = vec![10u8, 20, 30, 40];
        apply_filter(&mut buf, 1, 1, 2, 0);
        assert_eq!(&buf, &[245u8, 235, 225, 40]);
    }

    #[test]
    fn rle_roundtrip_restores_bytes() {
        let src: Vec<u8> = [vec![7u8; 300], vec![1, 2, 3], vec![9u8; 40]].concat();
        let mut enc = vec![0u8; src.len() * 2];
        let n = rle_encode_into(&src, &mut enc);
        let mut dec = vec![0u8; src.len()];
        let m = rle_decode_into(&enc[..n], &mut dec);
        assert_eq!(m, src.len());
        assert_eq!(dec, src);
        assert!(n < src.len(), "runs should compress: {n} !< {}", src.len());
    }

    #[test]
    fn blur_spreads_impulse_with_edge_clamp() {
        // 3x3 grayscale image, only center = 90, radius 1 (3x3 window).
        let mut buf = vec![0u8; 3 * 3 * 4];
        for px in buf.chunks_exact_mut(4) {
            px[3] = 255;
        }
        buf[(1 * 3 + 1) * 4] = 90;
        buf[(1 * 3 + 1) * 4 + 1] = 90;
        buf[(1 * 3 + 1) * 4 + 2] = 90;
        apply_filter(&mut buf, 3, 3, 3, 1);
        // Every pixel's clamped 3x3 window includes the center exactly
        // once, so every pixel averages 90/9 = 10.
        for px in buf.chunks_exact(4) {
            assert_eq!(&px[..3], &[10u8, 10, 10]);
            assert_eq!(px[3], 255); // alpha preserved
        }
    }

    fn enc(buf: &[u8], mode: u32) -> Vec<u8> {
        let mut out = vec![0u8; buf.len() * 3 + 16];
        let n = stuff_encode_into(mode, buf, &mut out).unwrap();
        out.truncate(n);
        out
    }

    fn dec(buf: &[u8], mode: u32) -> Vec<u8> {
        let mut out = vec![0u8; buf.len() + 16];
        let n = stuff_decode_into(mode, buf, &mut out).unwrap();
        out.truncate(n);
        out
    }

    fn roundtrip(buf: &[u8], mode: u32) {
        let e = enc(buf, mode);
        let d = dec(&e, mode);
        assert_eq!(d, buf, "roundtrip failed for mode {mode}");
    }

    #[test]
    fn bit_stuff_known_vectors_and_roundtrip() {
        assert_eq!(enc(b"11111", MODE_BIT), b"111110");
        assert_eq!(dec(b"111110", MODE_BIT), b"11111");
        assert_eq!(enc(b"111111", MODE_BIT), b"1111101");
        assert_eq!(enc(b"111110111111", MODE_BIT), b"11111001111101");
        for s in [
            "0",
            "1",
            "11111",
            "1111111111",
            "011111101111111111011111",
            "0000000000",
        ] {
            roundtrip(s.as_bytes(), MODE_BIT);
        }
        assert!(stuff_encode_into(MODE_BIT, b"1012", &mut [0u8; 64]).is_err());
        assert!(stuff_decode_into(MODE_BIT, b"111111", &mut [0u8; 64]).is_err());
    }

    #[test]
    fn can_stuff_known_vectors_and_roundtrip() {
        assert_eq!(enc(b"00000", MODE_CAN), b"000001");
        assert_eq!(enc(b"111111", MODE_CAN), b"1111101");
        assert_eq!(dec(b"1111101", MODE_CAN), b"111111");
        for s in [
            "0",
            "00000",
            "0000011111",
            "1111100000",
            "1010101010101010",
            "11111111111111111111",
        ] {
            let e = enc(s.as_bytes(), MODE_CAN);
            dassert_can_max_run(&e);
            assert_eq!(dec(&e, MODE_CAN), s.as_bytes());
            roundtrip(s.as_bytes(), MODE_CAN);
        }
    }

    fn dassert_can_max_run(bits: &[u8]) {
        let mut run = 0usize;
        let mut last = 0u8;
        for &b in bits {
            if b == last {
                run += 1;
            } else {
                last = b;
                run = 1;
            }
            assert!(
                run <= 5,
                "CAN wire run exceeded 5: {:?}",
                String::from_utf8_lossy(bits)
            );
        }
    }

    #[test]
    fn char_stuff_dle_vectors_and_roundtrip() {
        assert_eq!(
            enc(b"A\x10B", MODE_CHAR),
            [DLE, STX, b'A', DLE, DLE, b'B', DLE, ETX]
        );
        assert_eq!(
            dec(&[DLE, STX, b'A', DLE, DLE, b'B', DLE, ETX], MODE_CHAR),
            b"A\x10B"
        );
        // STX/ETX in data need no escape because only DLE is special.
        let with_stx = b"\x02start\x03\x10!";
        assert_eq!(
            enc(with_stx, MODE_CHAR),
            [DLE, STX, 0x02, b's', b't', b'a', b'r', b't', 0x03, DLE, DLE, b'!', DLE, ETX]
        );
        for s in [
            &b""[..],
            &b"plain text"[..],
            &b"\x10"[..],
            &b"\x10\x10\x10end"[..],
            &b"\x02\x03"[..],
        ] {
            roundtrip(s, MODE_CHAR);
        }
        assert!(stuff_decode_into(MODE_CHAR, &[DLE, STX, b'a'], &mut [0u8; 16]).is_err());
        assert!(
            stuff_decode_into(MODE_CHAR, &[DLE, STX, DLE, b'X', DLE, ETX], &mut [0u8; 16]).is_err()
        );
    }

    #[test]
    fn byte_stuff_ppp_vectors_and_roundtrip() {
        assert_eq!(enc(b"A~B", MODE_BYTE), [0x7E, b'A', 0x7D, 0x5E, b'B', 0x7E]);
        assert_eq!(enc(b"\x0a", MODE_BYTE), [0x7E, 0x7D, 0x2A, 0x7E]);
        assert_eq!(dec(&[0x7E, 0x7D, 0x5E, 0x7E], MODE_BYTE), b"~");
        assert_eq!(dec(&[0x7E, 0x7D, 0x2A, 0x7E], MODE_BYTE), b"\n");
        for s in [
            &b""[..],
            &b"Ferris ~ loves\nRust\x7d"[..],
            &b"\x00\x01\x1f\x20\x7e\x7d\xff"[..],
        ] {
            roundtrip(s, MODE_BYTE);
        }
        assert!(stuff_decode_into(MODE_BYTE, &[0x7E, 0x0a, 0x7E], &mut [0u8; 16]).is_err());
    }

    #[test]
    fn slip_vectors_and_roundtrip() {
        assert_eq!(
            enc(b"\xc0\xdbA", MODE_SLIP),
            [0xC0, 0xDB, 0xDC, 0xDB, 0xDD, b'A', 0xC0]
        );
        assert_eq!(
            dec(&[0xC0, 0xDB, 0xDC, 0xDB, 0xDD, b'A', 0xC0], MODE_SLIP),
            b"\xc0\xdbA"
        );
        for s in [&b""[..], &b"plain"[..], &b"\xc0\xdb\xc0"[..]] {
            roundtrip(s, MODE_SLIP);
        }
        assert!(stuff_decode_into(MODE_SLIP, &[0xC0, 0xDB, 0x00, 0xC0], &mut [0u8; 16]).is_err());
    }

    #[test]
    fn cobs_vectors_and_roundtrip() {
        assert_eq!(enc(b"", MODE_COBS), [1]);
        assert_eq!(enc(b"\x00", MODE_COBS), [1, 1]);
        assert_eq!(
            enc(b"\x11\x22\x00\x33", MODE_COBS),
            [3, 0x11, 0x22, 2, 0x33]
        );
        assert_eq!(enc(b"\x11\x00", MODE_COBS), [2, 0x11, 1]);
        assert_eq!(
            dec(&[3, 0x11, 0x22, 2, 0x33], MODE_COBS),
            b"\x11\x22\x00\x33"
        );
        assert_eq!(dec(&[1, 1], MODE_COBS), b"\x00");
        // Boundary: 254 non-zero bytes fill one 0xFF block; the encoder then
        // appends an empty 0x01 block (standard COBS). The 255th starts a new block.
        let n254 = vec![0xAAu8; 254];
        let e254 = enc(&n254, MODE_COBS);
        assert_eq!(e254.len(), 256);
        assert_eq!(e254[0], 0xFF);
        assert_eq!(e254[255], 1);
        assert_eq!(dec(&e254, MODE_COBS), n254);
        let mut with_zero = n254.clone();
        with_zero.push(0);
        let ez = enc(&with_zero, MODE_COBS);
        assert_eq!(ez.len(), 257);
        assert_eq!(&ez[255..], &[1, 1]);
        assert_eq!(dec(&ez, MODE_COBS), with_zero);
        let n255 = vec![0xAAu8; 255];
        let e255 = enc(&n255, MODE_COBS);
        assert_eq!(e255.len(), 257);
        assert_eq!(&e255[..2], [0xFF, 0xAA]);
        assert_eq!(&e255[255..], [2, 0xAA]);
        assert_eq!(dec(&e255, MODE_COBS), n255);
        let mixed: Vec<u8> = (0..80)
            .map(|i| if i % 7 == 0 { 0 } else { (i % 251) as u8 })
            .collect();
        roundtrip(&mixed, MODE_COBS);
        assert!(stuff_decode_into(MODE_COBS, &[0, 1], &mut [0u8; 16]).is_err());
        assert!(stuff_decode_into(MODE_COBS, &[5, 1], &mut [0u8; 16]).is_err());
    }

    #[test]
    fn stuff_exports_roundtrip_and_bench_checksum() {
        let bit_src = b"11111011111100011111";
        for mode in 1..=2u32 {
            #[allow(static_mut_refs)]
            unsafe {
                STUFF_IN[..bit_src.len()].copy_from_slice(bit_src);
            }
            let n = stuff_encode(mode, bit_src.len() as u32);
            assert_ne!(n, u32::MAX, "mode {mode}");
            let m = stuff_decode(mode, n);
            assert_eq!(m as usize, bit_src.len(), "mode {mode}");
            #[allow(static_mut_refs)]
            unsafe {
                assert_eq!(&STUFF_DEC[..bit_src.len()], bit_src);
            }
        }
        let src = b"Ferris ~ loves \x10stuffing\n\x7e COBS\x00!";
        #[allow(static_mut_refs)]
        unsafe {
            STUFF_IN[..src.len()].copy_from_slice(src);
        }
        for mode in 3..=6u32 {
            let n = stuff_encode(mode, src.len() as u32);
            assert_ne!(n, u32::MAX, "mode {mode}");
            let m = stuff_decode(mode, n);
            assert_eq!(m as usize, src.len(), "mode {mode}");
            #[allow(static_mut_refs)]
            unsafe {
                assert_eq!(&STUFF_DEC[..src.len()], src);
            }
        }
        // Bench checksum should equal FNV-1a over the encoded output repeated 3×.
        let n = stuff_encode(MODE_COBS, src.len() as u32) as usize;
        #[allow(static_mut_refs)]
        let encoded = unsafe { STUFF_OUT[..n].to_vec() };
        let mut expected = Vec::new();
        for _ in 0..3 {
            expected.extend_from_slice(&encoded);
        }
        assert_eq!(
            stuff_bench(MODE_COBS, src.len() as u32, 3),
            fnv1a32(&expected)
        );
    }
}
