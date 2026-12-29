//! Computer Networks Lab engines — real networking algorithms in Rust/WASM,
//! one submodule per curriculum group, zero external crates.
//!
//! Shared ABI (byte offsets into wasm linear memory):
//!   cn_in_ptr()    -> f32 buffer (16384 floats) for numeric inputs / graph edges
//!   cn_text_ptr()  -> u8 buffer (128 KiB) for text (bit strings, IPs, requests…)
//!   cn_bytes_ptr() -> u8 buffer (4 KiB) for raw byte payloads
//!   cn_out_ptr() / cn_out_len() -> JSON result of the last call (read immediately)
//!
//! Every submodule exports `#[no_mangle] pub extern "C" fn cn_*` functions that
//! read their inputs, call a pure core, and `publish()` JSON. Errors are returned
//! as `{"ok":false,"error":"..."}` — never panics across the WASM boundary.

#![allow(static_mut_refs)]

pub mod arq;
pub mod basics;
pub mod errors;
pub mod link;
pub mod network;
pub mod transport;

use std::fmt::Write as _;

pub const CN_IN_CAP: usize = 16_384;
pub const CN_OUT_CAP: usize = 512 * 1024;
pub const CN_TEXT_CAP: usize = 128 * 1024;
pub const CN_BYTES_CAP: usize = 4096;

static mut CN_IN: [f32; CN_IN_CAP] = [0.0; CN_IN_CAP];
static mut CN_OUT: [u8; CN_OUT_CAP] = [0; CN_OUT_CAP];
static mut CN_OUT_LEN: usize = 0;
static mut CN_TEXT: [u8; CN_TEXT_CAP] = [0; CN_TEXT_CAP];
static mut CN_BYTES: [u8; CN_BYTES_CAP] = [0; CN_BYTES_CAP];

#[no_mangle]
pub extern "C" fn cn_in_ptr() -> *mut f32 {
    unsafe { CN_IN.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn cn_text_ptr() -> *mut u8 {
    unsafe { CN_TEXT.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn cn_bytes_ptr() -> *mut u8 {
    unsafe { CN_BYTES.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn cn_out_ptr() -> *const u8 {
    unsafe { CN_OUT.as_ptr() }
}

#[no_mangle]
pub extern "C" fn cn_out_len() -> u32 {
    unsafe { CN_OUT_LEN as u32 }
}

pub fn publish(json: &str) -> u32 {
    let bytes = json.as_bytes();
    let n = bytes.len().min(CN_OUT_CAP);
    unsafe {
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), CN_OUT.as_mut_ptr(), n);
        CN_OUT_LEN = n;
    }
    n as u32
}

pub fn clean(v: f64) -> f64 {
    if v.is_finite() {
        v
    } else {
        0.0
    }
}

/// Compact JSON number (up to 6 decimals, trailing zeros trimmed, never NaN/inf).
pub fn num(v: f64) -> String {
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

/// JSON number with a fixed number of decimals (default 6, max 10).
pub fn num_fixed(v: f64, digits: usize) -> String {
    let v = clean(v);
    let d = digits.min(10);
    let s = format!("{:.*}", d, v);
    let s = s.trim_end_matches('0').trim_end_matches('.').to_string();
    if s == "-0" || s.is_empty() {
        "0".to_string()
    } else {
        s
    }
}

pub fn json_bool(b: bool) -> &'static str {
    if b {
        "true"
    } else {
        "false"
    }
}

/// Quoted, escaped JSON string.
pub fn json_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

pub fn json_f64_arr(xs: &[f64]) -> String {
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

pub fn json_f32_arr(xs: &[f32]) -> String {
    json_f64_arr(&xs.iter().map(|&v| v as f64).collect::<Vec<_>>())
}

pub fn json_u32_arr(xs: &[u32]) -> String {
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

pub fn json_i32_arr(xs: &[i32]) -> String {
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

pub fn json_str_arr(xs: &[String]) -> String {
    let mut out = String::from("[");
    for (i, x) in xs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&json_str(x));
    }
    out.push(']');
    out
}

pub fn read_in(n: usize) -> &'static [f32] {
    let n = n.min(CN_IN_CAP);
    unsafe { std::slice::from_raw_parts(CN_IN.as_ptr(), n) }
}

pub fn read_text(len: usize) -> String {
    let n = len.min(CN_TEXT_CAP);
    unsafe { String::from_utf8_lossy(std::slice::from_raw_parts(CN_TEXT.as_ptr(), n)).into_owned() }
}

pub fn read_bytes(len: usize) -> &'static [u8] {
    let n = len.min(CN_BYTES_CAP);
    unsafe { std::slice::from_raw_parts(CN_BYTES.as_ptr(), n) }
}

/// Uppercase hex string, two chars per byte.
pub fn hex_upper(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        let _ = write!(s, "{:02X}", b);
    }
    s
}

/// Space-separated uppercase hex bytes ("48 65 6C 6C 6F").
pub fn hex_spaced(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 3);
    for (i, &b) in bytes.iter().enumerate() {
        if i > 0 {
            s.push(' ');
        }
        let _ = write!(s, "{:02X}", b);
    }
    s
}

/// Printable ASCII rendering, '.' for non-printable bytes.
pub fn ascii_approx(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|&b| {
            if (0x20..=0x7e).contains(&b) {
                b as char
            } else {
                '.'
            }
        })
        .collect()
}

/// Deterministic PRNG for reproducible demos/tests.
pub struct Rng(pub u64);

impl Rng {
    pub fn new(seed: u32) -> Self {
        Rng((seed as u64)
            .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            .wrapping_add(1))
    }
    pub fn next_u64(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        self.0 ^ (self.0 >> 31)
    }
    pub fn f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}

/// CRC-32/IEEE (reflected polynomial 0xEDB88320, init/final XOR 0xFFFFFFFF).
/// Used for Ethernet FCS. Known check value: crc32_ieee(b"123456789") == 0xCBF43926.
pub fn crc32_ieee(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320u32 & mask);
        }
    }
    !crc
}

/// CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) used for HDLC/PPP FCS.
/// Known check value: crc16_ccitt(b"123456789") == 0x29B1.
pub fn crc16_ccitt(data: &[u8]) -> u16 {
    let mut crc = 0xFFFFu16;
    for &byte in data {
        crc ^= (byte as u16) << 8;
        for _ in 0..8 {
            if crc & 0x8000 != 0 {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc <<= 1;
            }
        }
    }
    crc
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crc_check_values() {
        assert_eq!(crc32_ieee(b"123456789"), 0xCBF4_3926);
        assert_eq!(crc16_ccitt(b"123456789"), 0x29B1);
    }

    #[test]
    fn json_escaping_and_numbers() {
        assert_eq!(json_str("a\"b\\c\n"), "\"a\\\"b\\\\c\\n\"");
        assert_eq!(num(1.5), "1.5");
        assert_eq!(num(f64::NAN), "0");
        assert_eq!(num_fixed(1.0 / 3.0, 4), "0.3333");
        assert_eq!(hex_upper(&[0x0a, 0xff]), "0AFF");
    }
}
