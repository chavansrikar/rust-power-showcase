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
    body: VecDeque<(i32, i32)>,
    dir: (i32, i32),
    pending: (i32, i32),
    food: (i32, i32),
    score: u32,
    alive: bool,
    won: bool,
    rng: Rng,
}

impl Engine {
    fn new(rng: Rng) -> Self {
        let mut e = Engine {
            body: VecDeque::from([(9, 10), (8, 10), (7, 10)]),
            dir: (1, 0),
            pending: (1, 0),
            food: (0, 0),
            score: 0,
            alive: true,
            won: false,
            rng,
        };
        e.spawn_food();
        e
    }

    fn spawn_food(&mut self) {
        let empty: Vec<(i32, i32)> = (0..W)
            .flat_map(|x| (0..H).map(move |y| (x, y)))
            .filter(|c| !self.body.contains(c))
            .collect();
        if empty.is_empty() {
            self.won = true;
            return;
        }
        let idx = self.rng.below(empty.len() as u64) as usize;
        self.food = empty[idx];
    }

    fn set_dir_code(&mut self, code: u32) {
        let next = match code {
            1 => (0, -1),
            2 => (0, 1),
            3 => (-1, 0),
            4 => (1, 0),
            _ => return,
        };
        if self.body.len() > 1 && next == (-self.dir.0, -self.dir.1) {
            return;
        }
        self.pending = next;
    }

    fn step(&mut self) {
        if !self.alive || self.won {
            return;
        }
        self.dir = self.pending;
        let (hx, hy) = *self.body.front().unwrap();
        let head = (hx + self.dir.0, hy + self.dir.1);
        let eats = head == self.food;
        if head.0 < 0 || head.0 >= W || head.1 < 0 || head.1 >= H {
            self.alive = false;
            return;
        }
        let collides = self
            .body
            .iter()
            .enumerate()
            .any(|(i, c)| *c == head && (eats || i + 1 != self.body.len()));
        if collides {
            self.alive = false;
            return;
        }
        self.body.push_front(head);
        if eats {
            self.score += 10;
            if self.body.len() as i32 == W * H {
                self.won = true;
            } else {
                self.spawn_food();
            }
        } else {
            self.body.pop_back();
        }
    }

    fn dir_name(&self) -> &'static str {
        match self.dir {
            (0, -1) => "up",
            (0, 1) => "down",
            (-1, 0) => "left",
            _ => "right",
        }
    }

    fn to_json(&self) -> String {
        let cells: Vec<String> = self
            .body
            .iter()
            .map(|&(x, y)| format!("[{x},{y}]"))
            .collect();
        format!(
            "{{\"snake\":[{}],\"food\":[{},{}],\"dir\":\"{}\",\"score\":{},\"alive\":{},\"won\":{},\"width\":{W},\"height\":{H}}}",
            cells.join(","),
            self.food.0,
            self.food.1,
            self.dir_name(),
            self.score,
            self.alive,
            self.won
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

#[allow(static_mut_refs)]
fn publish(s: &str) {
    let n = s.len().min(16384);
    unsafe {
        std::ptr::copy_nonoverlapping(
            s.as_bytes().as_ptr(),
            STATE_BUF.as_mut_ptr(),
            n,
        );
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
            Some(g) => {
                g.set_dir_code(dir_code);
                g.step();
            }
            None => GAME = Some(Engine::new(Rng::new(1))),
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
    let slice =
        unsafe { std::slice::from_raw_parts_mut(ptr as *mut u32, len as usize) };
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
pub extern "C" fn image_filter(
    ptr: u32,
    len: u32,
    w: u32,
    h: u32,
    mode: u32,
    radius: u32,
) -> u32 {
    let slice =
        unsafe { std::slice::from_raw_parts_mut(ptr as *mut u8, len as usize) };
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
    fn engine_moves_and_eats() {
        let mut e = Engine::new(Rng::new(7));
        let head = *e.body.front().unwrap();
        e.food = (head.0 + 1, head.1);
        e.step();
        assert_eq!(e.score, 10);
        assert_eq!(e.body.len(), 4);
    }

    #[test]
    fn engine_reversal_ignored() {
        let mut e = Engine::new(Rng::new(7));
        e.set_dir_code(3); // left, opposite of rightward travel
        assert_eq!(e.pending, (1, 0));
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
}
