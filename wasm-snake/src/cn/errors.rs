//! CN module 5: Error detection and correction — even/odd parity, 16-bit
//! Internet checksum, CRC polynomial long division with an XOR trace,
//! Hamming(7,4)-style single-bit correction, and a side-by-side comparison.

use super::{crc16_ccitt, json_bool, json_str, json_u32_arr, num, publish, read_text};

fn err(msg: impl Into<String>) -> String {
    format!("{{\"ok\":false,\"error\":{}}}", json_str(&msg.into()))
}

fn clean_bits(input: &str) -> Result<String, String> {
    let mut s = String::new();
    for (idx, ch) in input.chars().enumerate() {
        if ch.is_whitespace() || ch == '_' {
            continue;
        }
        if ch != '0' && ch != '1' {
            return Err(format!(
                "Invalid character '{}' at position {} — only 0 and 1 are allowed",
                ch,
                idx + 1
            ));
        }
        s.push(ch);
    }
    Ok(s)
}

fn bits_vec(s: &str) -> Vec<u8> {
    s.bytes().map(|b| b - b'0').collect()
}

fn vec_bits(v: &[u8]) -> String {
    v.iter()
        .map(|&b| if b & 1 == 1 { '1' } else { '0' })
        .collect()
}

fn fold16(mut sum: u32) -> u32 {
    while (sum >> 16) != 0 {
        sum = (sum & 0xFFFF) + (sum >> 16);
    }
    sum
}

// ---------------------------------------------------------------------------
// 1. Parity
// ---------------------------------------------------------------------------

fn parity_encode_core(bits: &str, mode: u32) -> Result<String, String> {
    if mode > 1 {
        return Err("mode must be 0 (even) or 1 (odd)".into());
    }
    let data = clean_bits(bits)?;
    let data_len = data.len();
    if data_len > 256 {
        return Err("data is too long (max 256 bits)".into());
    }
    let ones = data.bytes().filter(|&b| b == b'1').count();
    let parity = if mode == 0 {
        if ones % 2 == 0 {
            0
        } else {
            1
        }
    } else if ones % 2 == 1 {
        0
    } else {
        1
    };
    let codeword = format!("{}{}", data, parity);
    let mname = if mode == 0 { "even" } else { "odd" };
    let explain = if mode == 0 {
        "Even parity: append the bit that makes the total number of 1s even."
    } else {
        "Odd parity: append the bit that makes the total number of 1s odd."
    };
    Ok(format!(
        "{{\"ok\":true,\"mode\":{},\"data\":{},\"dataLen\":{},\"ones\":{},\"parityBit\":{},\"codeword\":{},\"explanation\":{}}}",
        json_str(mname), json_str(&data), data_len, ones, parity, json_str(&codeword), json_str(explain)
    ))
}

#[no_mangle]
pub extern "C" fn cn_parity_encode(bits_len: u32, mode: u32) -> u32 {
    let text = read_text(bits_len as usize);
    publish(&match parity_encode_core(&text, mode) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

fn parity_check_core(bits: &str, mode: u32) -> Result<String, String> {
    if mode > 1 {
        return Err("mode must be 0 (even) or 1 (odd)".into());
    }
    let recv = clean_bits(bits)?;
    if recv.is_empty() {
        return Err("received codeword is empty — include the data bits and the parity bit".into());
    }
    if recv.len() > 257 {
        return Err("codeword is too long (max 257 bits)".into());
    }
    let ones = recv.bytes().filter(|&b| b == b'1').count();
    let valid = if mode == 0 {
        ones % 2 == 0
    } else {
        ones % 2 == 1
    };
    let mname = if mode == 0 { "even" } else { "odd" };
    Ok(format!(
        "{{\"ok\":true,\"mode\":{},\"received\":{},\"ones\":{},\"valid\":{},\"syndrome\":{},\"errorPos\":null,\"detected\":{},\"correctable\":false,\"note\":\"Parity detects an odd number of bit errors but cannot locate them.\"}}",
        json_str(mname), json_str(&recv), ones, json_bool(valid), if valid { 0 } else { 1 }, json_bool(!valid)
    ))
}

#[no_mangle]
pub extern "C" fn cn_parity_check(bits_len: u32, mode: u32) -> u32 {
    let text = read_text(bits_len as usize);
    publish(&match parity_check_core(&text, mode) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

// ---------------------------------------------------------------------------
// 2. 16-bit Internet checksum
// ---------------------------------------------------------------------------

fn parse_hex_words(text: &str) -> Result<Vec<u16>, String> {
    let mut words = Vec::new();
    for tok in text.split(|c: char| c.is_whitespace() || c == ',' || c == ';') {
        if tok.is_empty() {
            continue;
        }
        let t = tok
            .strip_prefix("0x")
            .or_else(|| tok.strip_prefix("0X"))
            .unwrap_or(tok);
        if t.is_empty() || t.len() > 4 || !t.chars().all(|c| c.is_ascii_hexdigit()) {
            return Err(format!("invalid 16-bit hex word '{}'", tok));
        }
        let v = u16::from_str_radix(t, 16).map_err(|_| format!("invalid hex word '{}'", tok))?;
        words.push(v);
    }
    if words.is_empty() {
        return Err("enter at least one 16-bit hex word (e.g. 4500 003C)".into());
    }
    if words.len() > 64 {
        return Err("too many words (max 64)".into());
    }
    Ok(words)
}

fn checksum_core(text: &str, corrupt_word: i32, corrupt_bit: u32) -> Result<String, String> {
    let words = parse_hex_words(text)?;
    let count = words.len();
    let mut raw_sum: u32 = 0;
    for &w in &words {
        raw_sum += w as u32;
    }
    let wrapped = fold16(raw_sum);
    let checksum = (!(wrapped as u16)) & 0xFFFF;
    let mut transmitted: Vec<u16> = words.clone();
    transmitted.push(checksum);
    if corrupt_word < -1 || (corrupt_word >= 0 && corrupt_word as usize > count) {
        return Err(format!(
            "corrupt_word must be -1 (none) or in 0..={} (the last index is the checksum word)",
            count
        ));
    }
    if corrupt_word >= 0 {
        if corrupt_bit > 15 {
            return Err("corrupt_bit must be between 0 and 15 (0 = least-significant bit)".into());
        }
    }
    let mut received = transmitted.clone();
    if corrupt_word >= 0 {
        received[corrupt_word as usize] ^= 1u16 << corrupt_bit;
    }
    let mut verify_raw: u32 = 0;
    for &w in &received {
        verify_raw += w as u32;
    }
    let verify_wrapped = fold16(verify_raw);
    let valid = verify_wrapped == 0xFFFF;
    let verify_checksum = (!(verify_wrapped as u16)) & 0xFFFF;
    let u16_arr = |a: &[u16]| json_u32_arr(&a.iter().map(|&x| x as u32).collect::<Vec<_>>());
    let note = if valid {
        "Verification folds the sum of all received words (including the checksum) to 0xFFFF — no error detected.".to_string()
    } else if corrupt_word >= 0 {
        format!(
            "One bit flip in word {} produced a verification sum of 0x{:04X} instead of 0xFFFF — the checksum detects the error (but cannot locate or fix it).",
            corrupt_word, verify_wrapped
        )
    } else {
        "The checksum does not verify.".to_string()
    };
    Ok(format!(
        "{{\"ok\":true,\"words\":{},\"wordCount\":{},\"rawSum\":{},\"wrappedSum\":{},\"checksum\":{},\"transmitted\":{},\"corruptWord\":{},\"corruptBit\":{},\"received\":{},\"verifyRawSum\":{},\"verifyWrappedSum\":{},\"verifyChecksum\":{},\"valid\":{},\"detectionNote\":{}}}",
        u16_arr(&words), count, raw_sum, wrapped, checksum, u16_arr(&transmitted),
        corrupt_word, corrupt_bit, u16_arr(&received), verify_raw, verify_wrapped, verify_checksum,
        json_bool(valid), json_str(&note)
    ))
}

#[no_mangle]
pub extern "C" fn cn_checksum(text_len: u32, corrupt_word: i32, corrupt_bit: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&match checksum_core(&text, corrupt_word, corrupt_bit) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

// ---------------------------------------------------------------------------
// 3. CRC polynomial division with a full XOR trace
// ---------------------------------------------------------------------------

fn crc_divide(padded: &[u8], poly: &[u8]) -> (Vec<(usize, String, String, String)>, u32, Vec<u8>) {
    let mut work = padded.to_vec();
    let mut steps = Vec::new();
    let mut skipped = 0u32;
    let last = padded.len().saturating_sub(poly.len());
    for pos in 0..=last {
        if work[pos] == 0 {
            skipped += 1;
            continue;
        }
        let before = vec_bits(&work);
        let mut aligned = vec![b'0'; padded.len()];
        for (k, &p) in poly.iter().enumerate() {
            aligned[pos + k] = if p == 1 { b'1' } else { b'0' };
        }
        for (k, &p) in poly.iter().enumerate() {
            work[pos + k] ^= p;
        }
        let after = vec_bits(&work);
        steps.push((pos, before, String::from_utf8(aligned).unwrap(), after));
    }
    (steps, skipped, work)
}

fn steps_json(steps: &[(usize, String, String, String)]) -> String {
    steps
        .iter()
        .map(|(pos, b, x, a)| {
            format!(
                "{{\"pos\":{},\"before\":{},\"xor\":{},\"after\":{}}}",
                pos,
                json_str(b),
                json_str(x),
                json_str(a)
            )
        })
        .collect::<Vec<_>>()
        .join(",")
}

fn crc_core(text: &str, corrupt_pos: i32) -> Result<String, String> {
    let mut lines = text.split('\n');
    let data_line = lines.next().unwrap_or("");
    let poly_line = match lines.next() {
        Some(l) => l,
        None => {
            return Err("input needs two lines: data bits, then generator polynomial bits".into())
        }
    };
    let data = clean_bits(data_line)?;
    let poly = clean_bits(poly_line)?;
    if data.is_empty() || data.len() > 128 {
        return Err("data bits must be 1..=128 bits".into());
    }
    if poly.len() < 2 || poly.len() > 33 {
        return Err("generator polynomial must be 2..=33 bits (degree 1..=32)".into());
    }
    if !poly.starts_with('1') {
        return Err("generator polynomial must start with 1".into());
    }
    let degree = poly.len() - 1;
    let data_v = bits_vec(&data);
    let poly_v = bits_vec(&poly);
    let mut padded_v = data_v.clone();
    padded_v.extend(std::iter::repeat(0).take(degree));
    let padded = vec_bits(&padded_v);
    let (steps, skipped, work) = crc_divide(&padded_v, &poly_v);
    let remainder: String = work[work.len() - degree..]
        .iter()
        .map(|&b| if b == 1 { '1' } else { '0' })
        .collect();
    let codeword = format!("{}{}", data, remainder);
    let cw_len = codeword.len();
    let mut received = codeword.clone();
    if corrupt_pos < 0 {
        return Err("corrupt_pos must be 0 (no corruption) or a 1-based bit position".into());
    }
    if corrupt_pos > 0 {
        if corrupt_pos as usize > cw_len {
            return Err(format!(
                "corrupt_pos {} is outside the codeword ({} bits)",
                corrupt_pos, cw_len
            ));
        }
        let idx = corrupt_pos as usize - 1;
        let mut cv = bits_vec(&received);
        cv[idx] ^= 1;
        received = vec_bits(&cv);
    }
    let recv_v = bits_vec(&received);
    let (vsteps, vskipped, vwork) = crc_divide(&recv_v, &poly_v);
    let verify_rem: String = vwork[vwork.len() - degree..]
        .iter()
        .map(|&b| if b == 1 { '1' } else { '0' })
        .collect();
    let valid = verify_rem.bytes().all(|b| b == b'0');
    let note = if corrupt_pos == 0 {
        "The codeword is data followed by the CRC remainder (zero-padded division); dividing it again yields an all-zero remainder."
    } else if valid {
        "The flipped bit was not detectable by this generator (a CRC weakness for that pattern)."
    } else {
        "The received codeword does not divide evenly — the non-zero remainder reveals a transmission error."
    };
    Ok(format!(
        "{{\"ok\":true,\"data\":{},\"poly\":{},\"degree\":{},\"nData\":{},\"padded\":{},\"steps\":[{}],\"stepCount\":{},\"skipped\":{},\"remainder\":{},\"codeword\":{},\"received\":{},\"corruptPos\":{},\"verifySteps\":[{}],\"verifyStepCount\":{},\"verifySkipped\":{},\"verifyRemainder\":{},\"valid\":{},\"note\":{}}}",
        json_str(&data), json_str(&poly), degree, data.len(), json_str(&padded), steps_json(&steps),
        steps.len(), skipped, json_str(&remainder), json_str(&codeword), json_str(&received), corrupt_pos,
        steps_json(&vsteps), vsteps.len(), vskipped, json_str(&verify_rem), json_bool(valid), json_str(note)
    ))
}

#[no_mangle]
pub extern "C" fn cn_crc(text_len: u32, corrupt_pos: i32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&match crc_core(&text, corrupt_pos) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

// ---------------------------------------------------------------------------
// 4. Hamming single-bit error correction
// ---------------------------------------------------------------------------

fn hamming_r(n: usize) -> usize {
    let mut r = 1usize;
    while (1usize << r) < n + r + 1 {
        r += 1;
    }
    r
}

fn hamming_encode_core(bits: &str) -> Result<String, String> {
    let data = clean_bits(bits)?;
    let n = data.len();
    if n == 0 || n > 64 {
        return Err("data must be 1..=64 bits".into());
    }
    let r = hamming_r(n);
    let total = n + r;
    let mut cw = vec![0u8; total + 1];
    let mut data_positions = Vec::new();
    let mut idx = 0usize;
    for p in 1..=total {
        if p.is_power_of_two() {
            continue;
        }
        cw[p] = bits_vec(&data)[idx];
        data_positions.push(p);
        idx += 1;
    }
    let mut parity_positions = Vec::new();
    let mut parity_bits = Vec::new();
    let dv = bits_vec(&data);
    for k in 0..r {
        let p = 1usize << k;
        parity_positions.push(p);
        let mut covers = Vec::new();
        let mut x = 0u8;
        for (di, &dp) in data_positions.iter().enumerate() {
            if dp & p != 0 {
                covers.push(dp as u32);
                x ^= dv[di];
            }
        }
        cw[p] = x;
        parity_bits.push(format!(
            "{{\"pos\":{},\"value\":{},\"covers\":{}}}",
            p,
            x,
            json_u32_arr(&covers)
        ));
    }
    let codeword: String = (1..=total)
        .map(|p| if cw[p] == 1 { '1' } else { '0' })
        .collect();
    Ok(format!(
        "{{\"ok\":true,\"data\":{},\"nData\":{},\"parityCount\":{},\"totalBits\":{},\"parityPositions\":{},\"dataPositions\":{},\"parityBits\":[{}],\"codeword\":{},\"explanation\":\"Data bits sit in non-power-of-two positions; each parity bit at 2^k makes the XOR of all positions whose index has bit k set equal to 0 (even parity).\"}}",
        json_str(&data), n, r, total,
        json_u32_arr(&parity_positions.iter().map(|&x| x as u32).collect::<Vec<_>>()),
        json_u32_arr(&data_positions.iter().map(|&x| x as u32).collect::<Vec<_>>()),
        parity_bits.join(","), json_str(&codeword)
    ))
}

#[no_mangle]
pub extern "C" fn cn_hamming_encode(data_len: u32) -> u32 {
    let text = read_text(data_len as usize);
    publish(&match hamming_encode_core(&text) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

fn hamming_decode_bits(
    received: &[u8],
) -> Option<(usize, usize, Vec<(usize, u8)>, usize, Vec<u8>, bool)> {
    let total = received.len();
    let mut found = None;
    for r in 1..=8usize {
        if total > r && (1usize << r) >= total + 1 {
            let n = total - r;
            if n >= 1 && hamming_r(n) == r {
                found = Some(r);
                break;
            }
        }
    }
    let r = found?;
    let n = total - r;
    let mut checks = Vec::new();
    let mut syndrome = 0usize;
    for k in 0..r {
        let p = 1usize << k;
        let mut x = 0u8;
        for pos in 1..=total {
            if pos & p != 0 {
                x ^= received[pos - 1];
            }
        }
        checks.push((k, x));
        if x == 1 {
            syndrome |= p;
        }
    }
    let uncorrectable = syndrome > total;
    let mut corrected = received.to_vec();
    if syndrome >= 1 && syndrome <= total {
        corrected[syndrome - 1] ^= 1;
    }
    let mut data = Vec::new();
    for pos in 1..=total {
        if !pos.is_power_of_two() {
            data.push(corrected[pos - 1]);
        }
    }
    Some((r, n, checks, syndrome, corrected, uncorrectable))
}

fn hamming_decode_core(bits: &str) -> Result<String, String> {
    let received_s = clean_bits(bits)?;
    if received_s.is_empty() {
        return Err("received codeword is empty".into());
    }
    if received_s.len() > 120 {
        return Err("codeword is too long (max 120 bits)".into());
    }
    let rv = bits_vec(&received_s);
    let (r, n, checks, syndrome, corrected, uncorrectable) = match hamming_decode_bits(&rv) {
        Some(v) => v,
        None => {
            return Err(format!(
                "{} bits is not a valid Hamming codeword length (try 7, 12, 11, 15, 16…)",
                rv.len()
            ))
        }
    };
    let total = rv.len();
    let checks_json: Vec<String> = checks
        .iter()
        .map(|&(k, x)| {
            format!(
                "{{\"check\":{},\"parityPos\":{},\"xor\":{},\"ok\":{}}}",
                k,
                1usize << k,
                x,
                json_bool(x == 0)
            )
        })
        .collect();
    let data = vec_bits(&corrected[..]);
    let out_data: String = data
        .chars()
        .enumerate()
        .filter(|(i, _)| !(i + 1).is_power_of_two())
        .map(|(_, c)| c)
        .collect();
    let note = if syndrome == 0 {
        "No parity check failed — the codeword is valid.".to_string()
    } else if uncorrectable {
        format!("Syndrome {} points past the {} codeword bits: a multi-bit error occurred and cannot be corrected.", syndrome, total)
    } else {
        format!(
            "Syndrome {} identifies bit {} (1-based); flipping it recovers the original data.",
            syndrome, syndrome
        )
    };
    Ok(format!(
        "{{\"ok\":true,\"received\":{},\"totalBits\":{},\"nData\":{},\"parityCount\":{},\"parityChecks\":[{}],\"syndrome\":{},\"errorPos\":{},\"errorFound\":{},\"uncorrectable\":{},\"corrected\":{},\"data\":{},\"note\":{}}}",
        json_str(&received_s), total, n, r, checks_json.join(","), syndrome, syndrome,
        json_bool(syndrome != 0), json_bool(uncorrectable), json_str(&vec_bits(&corrected)),
        json_str(&out_data), json_str(&note)
    ))
}

#[no_mangle]
pub extern "C" fn cn_hamming_decode(bits_len: u32) -> u32 {
    let text = read_text(bits_len as usize);
    publish(&match hamming_decode_core(&text) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

// ---------------------------------------------------------------------------
// 5. Compare error-control schemes on the same corrupted data
// ---------------------------------------------------------------------------

fn crc16_bits(data: &[u8]) -> u16 {
    let mut bytes = Vec::new();
    let mut i = 0;
    while i < data.len() {
        let mut b = 0u8;
        for k in 0..8 {
            b = (b << 1)
                | if i + k < data.len() {
                    data[i + k] & 1
                } else {
                    0
                };
        }
        bytes.push(b);
        i += 8;
    }
    crc16_ccitt(&bytes)
}

fn hamming_compare_block(block: &[u8; 4]) -> (Vec<u8>, [u8; 7]) {
    // Data in positions 3,5,6,7 (1-based); even parity at 1,2,4.
    let mut cw = [0u8; 7];
    cw[2] = block[0];
    cw[4] = block[1];
    cw[5] = block[2];
    cw[6] = block[3];
    cw[0] = cw[2] ^ cw[4] ^ cw[6];
    cw[1] = cw[2] ^ cw[5] ^ cw[6];
    cw[3] = cw[4] ^ cw[5] ^ cw[6];
    (cw.to_vec(), cw)
}

fn hamming_compare_decode(cw: &[u8]) -> (Vec<u8>, usize) {
    let mut w = cw.to_vec();
    let mut syn = 0usize;
    for k in 0..3 {
        let p = 1usize << k;
        let mut x = 0u8;
        for pos in 1..=7 {
            if pos & p != 0 {
                x ^= w[pos - 1];
            }
        }
        if x == 1 {
            syn |= p;
        }
    }
    if syn >= 1 && syn <= 7 {
        w[syn - 1] ^= 1;
    }
    (vec![w[2], w[4], w[5], w[6]], syn)
}

fn error_compare_core(data_in: &str, error_pos: u32, burst_len: u32) -> Result<String, String> {
    let data_s = clean_bits(data_in)?;
    let data = bits_vec(&data_s);
    let n = data.len();
    if n < 4 || n > 64 {
        return Err("data must be 4..=64 bits".into());
    }
    if error_pos > n as u32 {
        return Err(format!("error_pos must be 0 (none) or 1..={}", n));
    }
    if burst_len == 0 || burst_len > 64 {
        return Err("burst_len must be between 1 and 64".into());
    }
    let mut corrupted = data.clone();
    if error_pos > 0 {
        for i in 0..burst_len {
            let idx = error_pos as usize - 1 + i as usize;
            if idx < n {
                corrupted[idx] ^= 1;
            }
        }
    }
    let corrupted_s = vec_bits(&corrupted);
    let measured_burst = if error_pos == 0 {
        0
    } else {
        ((error_pos - 1 + burst_len).min(n as u32) - (error_pos - 1))
    };

    // --- Even parity (1 parity bit over the whole block) ---
    // The sender appended the even-parity bit for the ORIGINAL data. The
    // receiver checks the total ones in (received data + received parity bit):
    // an odd number of flips changes that parity, an even number does not.
    let orig_ones = data.iter().map(|&b| b as u32).sum::<u32>();
    let corr_ones = corrupted.iter().map(|&b| b as u32).sum::<u32>();
    let par_ok = (orig_ones + corr_ones) % 2 == 0;
    let par_detected = measured_burst > 0 && !par_ok;
    let par_json = format!(
        "{{\"overheadPct\":{},\"detected\":{},\"corrected\":false,\"note\":{}}}",
        num(100.0 / n as f64),
        json_bool(par_detected),
        json_str(if par_detected {
            "Parity changed because an odd number of bits flipped."
        } else if measured_burst == 0 {
            "No error injected; parity passes."
        } else {
            "An even number of flipped bits leaves parity unchanged — the error is invisible."
        })
    );

    // --- 16-bit Internet checksum over zero-padded data bits ---
    let words_n = (n + 15) / 16;
    let mk_words = |bits: &[u8]| -> Vec<u16> {
        let mut ws = Vec::with_capacity(words_n);
        for w in 0..words_n {
            let mut v = 0u16;
            for b in 0..16 {
                let idx = w * 16 + b;
                v = (v << 1)
                    | if idx < bits.len() {
                        bits[idx] as u16
                    } else {
                        0
                    };
            }
            ws.push(v);
        }
        ws
    };
    let orig_words = mk_words(&data);
    let recv_words = mk_words(&corrupted);
    let add_words = |ws: &[u16]| -> u32 {
        let mut s = 0u32;
        for &w in ws {
            s += w as u32;
        }
        s
    };
    let orig_sum = fold16(add_words(&orig_words));
    let csum = (!(orig_sum as u16)) & 0xFFFF;
    let verify_sum = fold16(add_words(&recv_words) + csum as u32);
    let cks_detected = verify_sum != 0xFFFF;
    let cks_json = format!(
        "{{\"overheadPct\":{},\"detected\":{},\"corrected\":false,\"checksum\":{},\"verifySum\":{},\"note\":{}}}",
        num(16.0 / n as f64 * 100.0),
        json_bool(cks_detected),
        csum,
        verify_sum,
        json_str(if cks_detected {
            "The one's-complement sum including the checksum no longer folds to 0xFFFF."
        } else if measured_burst == 0 {
            "No error injected; the checksum verifies."
        } else {
            "The error pattern cancels in the one's-complement sum — undetected."
        })
    );

    // --- CRC-16/CCITT-FALSE over packed bytes ---
    let orig_fcs = crc16_bits(&data);
    let recv_fcs = crc16_bits(&corrupted);
    let crc_detected = orig_fcs != recv_fcs;
    let crc_json = format!(
        "{{\"overheadPct\":{},\"detected\":{},\"corrected\":false,\"fcs\":{},\"computed\":{},\"note\":{}}}",
        num(16.0 / n as f64 * 100.0),
        json_bool(crc_detected),
        orig_fcs,
        recv_fcs,
        json_str(if crc_detected {
            "Recomputing CRC-16 over the received bits gives a different FCS."
        } else if measured_burst == 0 {
            "No error injected; FCS matches."
        } else {
            "This burst is a multiple of the CRC polynomial — undetected."
        })
    );

    // --- Hamming(7,4), 4 data bits per 7-bit block ---
    let blocks = (n + 3) / 4;
    let mut enc: Vec<u8> = Vec::with_capacity(blocks * 7);
    let mut padded_data: Vec<u8> = Vec::with_capacity(blocks * 4);
    for b in 0..blocks {
        let mut blk = [0u8; 4];
        for j in 0..4 {
            let idx = b * 4 + j;
            blk[j] = if idx < n { data[idx] } else { 0 };
            padded_data.push(blk[j]);
        }
        let (_, cw) = hamming_compare_block(&blk);
        enc.extend_from_slice(&cw);
    }
    let mut enc_corrupt = enc.clone();
    if error_pos > 0 {
        for i in 0..burst_len {
            let idx = error_pos as usize - 1 + i as usize;
            if idx < enc_corrupt.len() {
                enc_corrupt[idx] ^= 1;
            }
        }
    }
    let mut detected = false;
    let mut corrected_blocks = 0usize;
    let mut all_ok = true;
    for b in 0..blocks {
        let cw = &enc_corrupt[b * 7..b * 7 + 7];
        let (dec, syn) = hamming_compare_decode(cw);
        if syn != 0 {
            detected = true;
        }
        let ok = dec == padded_data[b * 4..b * 4 + 4];
        if syn != 0 && ok {
            corrected_blocks += 1;
        }
        if !ok {
            all_ok = false;
        }
    }
    let ham_json = format!(
        "{{\"overheadPct\":{},\"errorPos\":{},\"detected\":{},\"corrected\":{},\"correctedBlocks\":{},\"totalBlocks\":{},\"note\":{}}}",
        num((blocks * 3) as f64 / n as f64 * 100.0),
        error_pos,
        json_bool(detected),
        json_bool(all_ok),
        corrected_blocks,
        blocks,
        json_str(if measured_burst == 0 {
            "No error injected; every block decodes cleanly."
        } else if all_ok {
            "Each block contained at most one flipped bit, so Hamming located and corrected them all."
        } else {
            "The burst hit a block in two or more bits: Hamming can mis-correct when multiple errors land in one 7-bit block."
        })
    );
    let summary = if measured_burst == 0 {
        "No errors injected: parity, checksum and CRC all pass; Hamming round-trips the data unchanged.".to_string()
    } else {
        format!(
            "Burst of {} bit(s) at position {}: parity {}, checksum {}, CRC {}, Hamming {}/{} blocks corrected.",
            measured_burst,
            error_pos,
            if par_detected { "detects" } else { "misses" },
            if cks_detected { "detects" } else { "misses" },
            if crc_detected { "detects" } else { "misses" },
            corrected_blocks,
            blocks
        )
    };
    Ok(format!(
        "{{\"ok\":true,\"data\":{},\"dataLen\":{},\"errorPos\":{},\"burstLen\":{},\"corrupted\":{},\"results\":{{\"parity\":{},\"checksum\":{},\"crc\":{},\"hamming\":{}}},\"summary\":{}}}",
        json_str(&data_s), n, error_pos, burst_len, json_str(&corrupted_s), par_json, cks_json, crc_json, ham_json, json_str(&summary)
    ))
}

#[no_mangle]
pub extern "C" fn cn_error_compare(data_len: u32, error_pos: u32, burst_len: u32) -> u32 {
    let text = read_text(data_len as usize);
    publish(&match error_compare_core(&text, error_pos, burst_len) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn contains(j: &str, p: &str) -> bool {
        j.contains(p)
    }

    #[test]
    fn parity_encode_check() {
        let j = parity_encode_core("1011", 0).unwrap();
        assert!(contains(&j, "\"parityBit\":1"));
        assert!(contains(&j, "\"codeword\":\"10111\""));
        let j = parity_encode_core("1011", 1).unwrap();
        assert!(contains(&j, "\"parityBit\":0"));
        assert!(contains(&j, "\"codeword\":\"10110\""));
        let j = parity_check_core("10111", 0).unwrap();
        assert!(contains(&j, "\"valid\":true"));
        let j = parity_check_core("10101", 0).unwrap();
        assert!(contains(&j, "\"valid\":false"));
        let j = parity_check_core("10010", 0).unwrap();
        assert!(
            contains(&j, "\"valid\":true"),
            "two flipped bits are invisible to parity"
        );
        assert!(parity_encode_core("abc", 0).is_err());
        assert!(parity_encode_core("1", 2).is_err());
    }

    #[test]
    fn checksum_vectors() {
        let j = checksum_core("4500 003C 1C46 4000 4006 0000 0A00 0002 0A00 0005", -1, 0).unwrap();
        assert!(contains(&j, "\"valid\":true"));
        let j = checksum_core("4500 003C 1C46 4000 4006 0000 0A00 0002 0A00 0005", 3, 1).unwrap();
        assert!(contains(&j, "\"valid\":false"));
        let j = checksum_core("0000 0000", -1, 0).unwrap();
        assert!(contains(&j, "\"checksum\":65535"));
        assert!(contains(&j, "\"valid\":true"));
        let j = checksum_core("4500 003C", 2, 0).unwrap();
        assert!(contains(&j, "\"valid\":false"));
        assert!(checksum_core("zzzz", -1, 0).is_err());
        assert!(checksum_core("1234", 5, 0).is_err());
    }

    #[test]
    fn crc_classic_polynomial_division() {
        let j = crc_core("1101011011\n10011", 0).unwrap();
        assert!(contains(&j, "\"remainder\":\"1110\""), "{}", j);
        assert!(contains(&j, "\"codeword\":\"11010110111110\""));
        assert!(contains(&j, "\"valid\":true"));
        assert!(
            contains(&j, "\"stepCount\":4"),
            "classic trace has 4 XOR steps"
        );
        let j = crc_core("1101011011\n10011", 3).unwrap();
        assert!(contains(&j, "\"valid\":false"));
        assert!(crc_core("1101011011\n10011", 15).is_err());
        assert!(crc_core("1101011011", 0).is_err());
        assert!(crc_core("1101011011\n00011", 0).is_err());
    }

    #[test]
    fn hamming_encodes_and_corrects() {
        let j = hamming_encode_core("1011").unwrap();
        assert!(contains(&j, "\"codeword\":\"0110011\""), "{}", j);
        assert!(contains(&j, "\"parityCount\":3"));
        let dec = hamming_decode_core("0110011").unwrap();
        assert!(contains(&dec, "\"data\":\"1011\""));
        assert!(contains(&dec, "\"syndrome\":0"));
        assert!(contains(&dec, "\"errorFound\":false"));
        for bit in 1..=7 {
            let mut cw: Vec<char> = "0110011".chars().collect();
            cw[bit - 1] = if cw[bit - 1] == '1' { '0' } else { '1' };
            let s: String = cw.into_iter().collect();
            let d = hamming_decode_core(&s).unwrap();
            assert!(contains(&d, "\"data\":\"1011\""), "bit {} -> {}", bit, d);
            assert!(contains(&d, &format!("\"syndrome\":{}", bit)));
            assert!(contains(&d, "\"errorFound\":true"));
        }
        let d = hamming_decode_core("0110011").unwrap();
        assert!(contains(&d, "\"data\":\"1011\""));
        assert!(hamming_encode_core("").is_err());
        assert!(hamming_decode_core("0101").is_err());
        for data in ["10110101", "00000000", "11111111", "101100111010"] {
            let e = hamming_encode_core(data).unwrap();
            let cw = e
                .split("\"codeword\":\"")
                .nth(1)
                .unwrap()
                .split('"')
                .next()
                .unwrap();
            let d = hamming_decode_core(cw).unwrap();
            assert!(
                contains(&d, &format!("\"data\":\"{}\"", data)),
                "roundtrip {}",
                data
            );
        }
    }

    #[test]
    fn comparison_schemes() {
        let none = error_compare_core("101101010011", 0, 1).unwrap();
        assert!(contains(&none, "\"detected\":false"));
        let single = error_compare_core("101101010011", 3, 1).unwrap();
        assert!(contains(
            &single,
            "\"parity\":{\"overheadPct\":8.333333,\"detected\":true"
        ));
        // Hamming fully corrects a single-bit error.
        assert!(contains(
            &single,
            "\"hamming\":{\"overheadPct\":75,\"errorPos\":3,\"detected\":true,\"corrected\":true"
        ));
        let burst8 = error_compare_core("101101010011", 2, 8).unwrap();
        assert!(contains(
            &burst8,
            "\"parity\":{\"overheadPct\":8.333333,\"detected\":false"
        ));
        assert!(contains(&burst8, "\"corrected\":false"));
        assert!(error_compare_core("101", 0, 1).is_err());
        assert!(error_compare_core("1011", 9, 1).is_err());
        assert!(error_compare_core("1011", 0, 2)
            .unwrap()
            .contains("\"corrected\":true"));
    }
}
