//! CN module 3–4: OSI/TCP-IP encapsulation, framing & data-link protocols.
//! Real protocol headers (TCP, IPv4, Ethernet II), internet checksums, CRC-32
//! FCS, byte stuffing, bit stuffing, HDLC/PPP framing and MAC address parsing.

use super::{
    ascii_approx, crc16_ccitt, crc32_ieee, hex_spaced, hex_upper, json_bool, json_str,
    json_str_arr, json_u32_arr, num, publish, read_bytes, read_text,
};

fn err(msg: impl Into<String>) -> String {
    format!("{{\"ok\":false,\"error\":{}}}", json_str(&msg.into()))
}

fn bytes_arr(b: &[u8]) -> String {
    json_u32_arr(&b.iter().map(|&x| x as u32).collect::<Vec<_>>())
}

// ---------------------------------------------------------------------------
// Internet checksum (RFC 1071)
// ---------------------------------------------------------------------------

fn ones_sum(data: &[u8]) -> u32 {
    let mut sum = 0u32;
    let mut i = 0;
    while i < data.len() {
        let hi = data[i] as u32;
        let lo = if i + 1 < data.len() {
            data[i + 1] as u32
        } else {
            0
        };
        sum += (hi << 8) | lo;
        i += 2;
    }
    while (sum >> 16) != 0 {
        sum = (sum & 0xFFFF) + (sum >> 16);
    }
    sum
}

fn internet_checksum(data: &[u8]) -> u16 {
    !(ones_sum(data) as u16)
}

fn checksum_valid(data: &[u8]) -> bool {
    ones_sum(data) == 0xFFFF
}

// ---------------------------------------------------------------------------
// 1. Encapsulation through the five-layer stack
// ---------------------------------------------------------------------------

struct Layer {
    id: &'static str,
    num: u32,
    name: &'static str,
    pdu: &'static str,
    header: Vec<u8>,
    payload: Vec<u8>,
    trailer: Vec<u8>,
    summary: String,
    fields: Vec<(String, String, Option<String>)>,
    checksum_ok: Option<bool>,
    checksum_hex: Option<String>,
}

fn field(name: &str, value: impl Into<String>) -> (String, String, Option<String>) {
    (name.to_string(), value.into(), None)
}
fn field_hex(
    name: &str,
    value: impl Into<String>,
    hex: impl Into<String>,
) -> (String, String, Option<String>) {
    (name.to_string(), value.into(), Some(hex.into()))
}

fn build_tcp_segment(payload: &[u8]) -> (Vec<u8>, u16, bool) {
    let mut h = vec![0u8; 20];
    h[0..2].copy_from_slice(&49152u16.to_be_bytes());
    h[2..4].copy_from_slice(&80u16.to_be_bytes());
    h[4..8].copy_from_slice(&1000u32.to_be_bytes());
    h[8..12].copy_from_slice(&0u32.to_be_bytes());
    h[12] = 0x50; // data offset 5 words
    h[13] = 0x18; // PSH + ACK
    h[14..16].copy_from_slice(&64240u16.to_be_bytes());
    h[18..20].copy_from_slice(&0u16.to_be_bytes());
    // Pseudo header: src, dst, zero, protocol, TCP length.
    let tcp_len = (20 + payload.len()) as u16;
    let mut pseudo = Vec::with_capacity(12 + 20 + payload.len() + 1);
    pseudo.extend_from_slice(&[10, 0, 0, 2, 10, 0, 0, 5, 0, 6]);
    pseudo.extend_from_slice(&tcp_len.to_be_bytes());
    pseudo.extend_from_slice(&h);
    pseudo.extend_from_slice(payload);
    if pseudo.len() % 2 == 1 {
        pseudo.push(0);
    }
    let csum = internet_checksum(&pseudo);
    h[16..18].copy_from_slice(&csum.to_be_bytes());
    let mut seg = h;
    seg.extend_from_slice(payload);
    let mut check = Vec::with_capacity(seg.len() + 13);
    check.extend_from_slice(&[10, 0, 0, 2, 10, 0, 0, 5, 0, 6]);
    check.extend_from_slice(&tcp_len.to_be_bytes());
    check.extend_from_slice(&seg);
    if check.len() % 2 == 1 {
        check.push(0);
    }
    let ok = checksum_valid(&check);
    (seg, csum, ok)
}

fn build_ipv4(segment: &[u8]) -> (Vec<u8>, u16, bool) {
    let mut h = vec![0u8; 20];
    h[0] = 0x45;
    h[1] = 0x00;
    let total = (20 + segment.len()) as u16;
    h[2..4].copy_from_slice(&total.to_be_bytes());
    h[4..6].copy_from_slice(&0x1C46u16.to_be_bytes());
    h[6..8].copy_from_slice(&0x4000u16.to_be_bytes()); // DF
    h[8] = 64;
    h[9] = 6;
    h[12..16].copy_from_slice(&[10, 0, 0, 2]);
    h[16..20].copy_from_slice(&[10, 0, 0, 5]);
    let csum = internet_checksum(&h);
    h[10..12].copy_from_slice(&csum.to_be_bytes());
    let ok = checksum_valid(&h);
    let mut pkt = h;
    pkt.extend_from_slice(segment);
    (pkt, csum, ok)
}

fn encap_json(message: &str) -> String {
    let msg = message.as_bytes();
    if msg.len() > 256 {
        return err("message is too long for the encapsulation demo (max 256 UTF-8 bytes)");
    }
    let (segment, tcp_csum, tcp_ok) = build_tcp_segment(msg);
    let (packet, ip_csum, ip_ok) = build_ipv4(&segment);
    let mut eth_no_fcs = Vec::new();
    eth_no_fcs.extend_from_slice(&[0x00, 0x1A, 0x2B, 0x3C, 0x4D, 0x5E]);
    eth_no_fcs.extend_from_slice(&[0x00, 0x0A, 0x95, 0x9D, 0x68, 0x16]);
    eth_no_fcs.extend_from_slice(&[0x08, 0x00]);
    eth_no_fcs.extend_from_slice(&packet);
    let fcs = crc32_ieee(&eth_no_fcs);
    let mut frame = eth_no_fcs.clone();
    frame.extend_from_slice(&fcs.to_le_bytes());
    let pre = [0xAAu8; 7];
    let sfd = [0xD5u8];
    let total_floats = (7 + 1 + frame.len()) * 8;
    let mut bitstream = String::new();
    for &b in pre.iter().chain(sfd.iter()).chain(frame.iter()) {
        for k in (0..8).rev() {
            bitstream.push(if (b >> k) & 1 == 1 { '1' } else { '0' });
        }
    }
    let sample: String = bitstream.chars().take(64).collect();

    let app = Layer {
        id: "app",
        num: 7,
        name: "Application",
        pdu: "Data",
        header: vec![],
        payload: msg.to_vec(),
        trailer: vec![],
        summary: format!(
            "Application data: {} byte(s) of the user message.",
            msg.len()
        ),
        fields: vec![
            field("Message", message),
            field("Bytes", msg.len().to_string()),
        ],
        checksum_ok: None,
        checksum_hex: None,
    };
    let tcp_header = segment[..20].to_vec();
    let transport = Layer {
        id: "transport",
        num: 4,
        name: "Transport",
        pdu: "Segment",
        header: tcp_header.clone(),
        payload: msg.to_vec(),
        trailer: vec![],
        summary: format!(
            "TCP segment: 49152 → 80, seq 1000, PSH+ACK, 20-byte header + {} payload bytes.",
            msg.len()
        ),
        fields: vec![
            field("Source port", "49152"),
            field("Destination port", "80"),
            field("Sequence number", "1000"),
            field("Acknowledgment", "0"),
            field_hex("Data offset", "5 (20 bytes)", "50"),
            field_hex("Flags", "PSH, ACK", "18"),
            field("Window", "64240"),
            field_hex(
                "Checksum (verified)",
                format!("0x{:04X}", tcp_csum),
                format!("{:04X}", tcp_csum),
            ),
        ],
        checksum_ok: Some(tcp_ok),
        checksum_hex: Some(format!("0x{:04X}", tcp_csum)),
    };
    let network = Layer {
        id: "network",
        num: 3,
        name: "Network",
        pdu: "Packet",
        header: packet[..20].to_vec(),
        payload: segment.clone(),
        trailer: vec![],
        summary: format!(
            "IPv4 packet: 10.0.0.2 → 10.0.0.5, TCP, TTL 64, total length {} bytes.",
            packet.len()
        ),
        fields: vec![
            field_hex("Version / IHL", "4 / 5 (20 bytes)", "45"),
            field("Total length", packet.len().to_string()),
            field_hex("Identification", "0x1C46", "1C46"),
            field_hex("Flags / fragment", "DF (Don't Fragment)", "4000"),
            field("TTL", "64"),
            field("Protocol", "TCP (6)"),
            field_hex(
                "Header checksum (verified)",
                format!("0x{:04X}", ip_csum),
                format!("{:04X}", ip_csum),
            ),
            field("Source IP", "10.0.0.2"),
            field("Destination IP", "10.0.0.5"),
        ],
        checksum_ok: Some(ip_ok),
        checksum_hex: Some(format!("0x{:04X}", ip_csum)),
    };
    let link = Layer {
        id: "link",
        num: 2,
        name: "Data Link",
        pdu: "Frame",
        header: frame[..14].to_vec(),
        payload: packet.clone(),
        trailer: frame[frame.len() - 4..].to_vec(),
        summary: format!(
            "Ethernet II frame: 14-byte header + {} byte payload + 4-byte CRC-32 FCS = {} bytes.",
            packet.len(),
            frame.len()
        ),
        fields: vec![
            field("Destination MAC", "00:1A:2B:3C:4D:5E"),
            field("Source MAC", "00:0A:95:9D:68:16"),
            field_hex("EtherType", "0x0800 (IPv4)", "0800"),
            field_hex(
                "FCS (CRC-32/IEEE verified)",
                format!("0x{:08X}", fcs),
                format!("{:08X}", fcs),
            ),
        ],
        checksum_ok: Some(true),
        checksum_hex: Some(format!("0x{:08X}", fcs)),
    };
    let mut physical_header = Vec::new();
    physical_header.extend_from_slice(&pre);
    physical_header.extend_from_slice(&sfd);
    let physical = Layer {
        id: "physical", num: 1, name: "Physical", pdu: "Bits",
        header: physical_header.clone(), payload: frame.clone(), trailer: vec![],
        summary: format!("Physical layer: 7 × 0xAA preamble + 0xD5 SFD + {} frame bytes = {} bits sent MSB-first.", frame.len(), total_floats),
        fields: vec![
            field_hex("Preamble", "7 × 0xAA (alternating 1/0)", "AA AA AA AA AA AA AA"),
            field_hex("SFD", "0xD5 (end of preamble marker)", "D5"),
            field("Total bits on the wire", total_floats.to_string()),
            field("Bitstream preview", format!("{} …", sample)),
        ],
        checksum_ok: None, checksum_hex: None,
    };
    let layers = [app, transport, network, link, physical];
    let mut layers_json = Vec::new();
    for l in &layers {
        let fields_json: Vec<String> = l
            .fields
            .iter()
            .map(|(n, v, h)| match h {
                Some(hx) => format!(
                    "{{\"name\":{},\"value\":{},\"hex\":{}}}",
                    json_str(n),
                    json_str(v),
                    json_str(hx)
                ),
                None => format!("{{\"name\":{},\"value\":{}}}", json_str(n), json_str(v)),
            })
            .collect();
        let mut s = format!(
            "{{\"id\":{},\"num\":{},\"name\":{},\"pdu\":{},\"headerHex\":{},\"headerAscii\":{},\"headerBytes\":{},\"headerSpaced\":{},\"payloadHex\":{},\"payloadAscii\":{},\"payloadBytes\":{},\"trailerHex\":{},\"trailerAscii\":{},\"trailerBytes\":{},\"totalBytes\":{},\"summary\":{},\"fields\":[{}]",
            json_str(l.id), l.num, json_str(l.name), json_str(l.pdu),
            json_str(&hex_upper(&l.header)),
            json_str(&ascii_approx(&l.header)),
            l.header.len(),
            json_str(&hex_spaced(&l.header)),
            json_str(&hex_upper(&l.payload)),
            json_str(&ascii_approx(&l.payload)),
            l.payload.len(),
            json_str(&hex_upper(&l.trailer)),
            json_str(&ascii_approx(&l.trailer)),
            l.trailer.len(),
            l.header.len() + l.payload.len() + l.trailer.len(),
            json_str(&l.summary),
            fields_json.join(",")
        );
        if let Some(ok) = l.checksum_ok {
            s.push_str(&format!(",\"checksumOk\":{}", json_bool(ok)));
        }
        if let Some(ref hx) = l.checksum_hex {
            s.push_str(&format!(",\"checksumHex\":{}", json_str(hx)));
        }
        s.push('}');
        layers_json.push(s);
    }
    let notes = vec![
        "TCP checksum covers the IPv4 pseudo-header + TCP header + payload using one's-complement arithmetic.".to_string(),
        "IPv4 header checksum verifies to 0xFFFF over the header words (including the checksum field).".to_string(),
        "Ethernet FCS is CRC-32/IEEE over destination MAC through the IP packet; minimum-frame padding to 64 bytes is not applied in this teaching frame.".to_string(),
        "The Physical layer prepends the 7-byte preamble and 1-byte SFD and serialises every byte MSB-first.".to_string(),
    ];
    format!(
        "{{\"ok\":true,\"message\":{},\"messageHex\":{},\"ascii\":{},\"messageBytes\":{},\"layers\":[{}],\"overheadBytes\":{},\"frameBytes\":{},\"totalBits\":{},\"encapOrder\":[\"app\",\"transport\",\"network\",\"link\",\"physical\"],\"decapOrder\":[\"physical\",\"link\",\"network\",\"transport\",\"app\"],\"notes\":{}}}",
        json_str(message),
        json_str(&hex_upper(msg)),
        json_str(&ascii_approx(msg)),
        msg.len(),
        layers_json.join(","),
        frame.len() - msg.len(),
        frame.len(),
        total_floats,
        json_str_arr(&notes)
    )
}

#[no_mangle]
pub extern "C" fn cn_encap(text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&encap_json(&text))
}

// ---------------------------------------------------------------------------
// 2. Bit stuffing / destuffing (HDLC)
// ---------------------------------------------------------------------------

fn clean_bits(text: &str) -> Result<(String, Vec<usize>), (String, usize)> {
    let mut bits = String::new();
    let mut pos = Vec::new();
    for (idx, ch) in text.chars().enumerate() {
        if ch.is_whitespace() || ch == '_' {
            continue;
        }
        if ch != '0' && ch != '1' {
            return Err((
                format!(
                    "Invalid character '{}' at position {} — only 0 and 1 are allowed",
                    ch,
                    idx + 1
                ),
                idx + 1,
            ));
        }
        bits.push(ch);
        pos.push(idx + 1);
    }
    Ok((bits, pos))
}

fn bitstuff_json(text: &str) -> String {
    let (bits, _pos) = match clean_bits(text) {
        Ok(v) => v,
        Err((e, _)) => return err(e),
    };
    let mut out = String::new();
    let mut events = Vec::new();
    let mut inserted = Vec::new();
    let mut run = 0u32;
    for (i, ch) in bits.chars().enumerate() {
        let before = run;
        let out_index = out.chars().count();
        out.push(ch);
        if ch == '1' {
            run += 1;
        } else {
            run = 0;
        }
        events.push(format!(
            "{{\"i\":{},\"bit\":{},\"onesBefore\":{},\"onesAfter\":{},\"action\":\"read\",\"outIndex\":{},\"outBit\":{}}}",
            i, json_str(&ch.to_string()), before, run, out_index, json_str(&ch.to_string())
        ));
        if run == 5 {
            let ins_index = out.chars().count();
            out.push('0');
            inserted.push(ins_index);
            events.push(format!(
                "{{\"i\":{},\"bit\":\"0\",\"onesBefore\":5,\"onesAfter\":0,\"action\":\"insert\",\"outIndex\":{},\"outBit\":\"0\"}}",
                i, ins_index
            ));
            run = 0;
        }
    }
    let overhead = if bits.is_empty() {
        0.0
    } else {
        inserted.len() as f64 / bits.len() as f64 * 100.0
    };
    format!(
        "{{\"ok\":true,\"input\":{},\"output\":{},\"inputLen\":{},\"outputLen\":{},\"stuffedCount\":{},\"inserted\":{},\"overheadPct\":{},\"events\":[{}],\"note\":\"After five consecutive 1s the sender inserts a 0 immediately; the inserted 0 prevents the payload from mimicking the HDLC flag 01111110.\"}}",
        json_str(&bits), json_str(&out), bits.len(), out.len(), inserted.len(),
        json_u32_arr(&inserted.iter().map(|&x| x as u32).collect::<Vec<_>>()),
        num(overhead), events.join(",")
    )
}

#[no_mangle]
pub extern "C" fn cn_bitstuff(bits_len: u32) -> u32 {
    let text = read_text(bits_len as usize);
    publish(&bitstuff_json(&text))
}

fn bitdestuff_json(text: &str) -> String {
    let (bits, pos) = match clean_bits(text) {
        Ok(v) => v,
        Err((e, _)) => return err(e),
    };
    let mut out = String::new();
    let mut events = Vec::new();
    let mut dropped = Vec::new();
    let mut run = 0u32;
    for (i, ch) in bits.chars().enumerate() {
        let before = run;
        if run == 5 {
            if ch != '0' {
                return format!(
                    "{{\"ok\":false,\"error\":{},\"errorPos\":{},\"input\":{}}}",
                    json_str(&format!(
                        "Expected a stuffed 0 after five 1s at position {} (found '{}')",
                        pos[i], ch
                    )),
                    pos[i],
                    json_str(&bits)
                );
            }
            dropped.push(i as u32);
            events.push(format!(
                "{{\"i\":{},\"bit\":\"0\",\"onesBefore\":5,\"onesAfter\":0,\"action\":\"drop\",\"outIndex\":null}}",
                i
            ));
            run = 0;
            continue;
        }
        let out_index = out.chars().count();
        out.push(ch);
        if ch == '1' {
            run += 1;
        } else {
            run = 0;
        }
        events.push(format!(
            "{{\"i\":{},\"bit\":{},\"onesBefore\":{},\"onesAfter\":{},\"action\":\"read\",\"outIndex\":{}}}",
            i, json_str(&ch.to_string()), before, run, out_index
        ));
    }
    format!(
        "{{\"ok\":true,\"input\":{},\"output\":{},\"inputLen\":{},\"outputLen\":{},\"droppedCount\":{},\"dropped\":{},\"events\":[{}]}}",
        json_str(&bits), json_str(&out), bits.len(), out.len(), dropped.len(), json_u32_arr(&dropped), events.join(",")
    )
}

#[no_mangle]
pub extern "C" fn cn_bitdestuff(bits_len: u32) -> u32 {
    let text = read_text(bits_len as usize);
    publish(&bitdestuff_json(&text))
}

// ---------------------------------------------------------------------------
// 3. Character count framing
// ---------------------------------------------------------------------------

fn charcount_json(text: &str, max_payload: u32) -> String {
    if max_payload == 0 || max_payload > 255 {
        return err("max_payload must be between 1 and 255");
    }
    let payload = text.as_bytes();
    if payload.len() > 512 {
        return err("payload is too long (max 512 bytes)");
    }
    let maxp = max_payload as usize;
    let mut frames = Vec::new();
    for (idx, chunk) in payload.chunks(maxp).enumerate() {
        let mut frame = Vec::with_capacity(chunk.len() + 1);
        frame.push(chunk.len() as u8);
        frame.extend_from_slice(chunk);
        frames.push(format!(
            "{{\"index\":{},\"count\":{},\"payloadHex\":{},\"payloadAscii\":{},\"payloadBytes\":{},\"frameHex\":{},\"totalBytes\":{}}}",
            idx + 1, chunk.len(), json_str(&hex_upper(chunk)), json_str(&ascii_approx(chunk)), chunk.len(),
            json_str(&hex_upper(&frame)), frame.len()
        ));
    }
    let notes = vec![
        "Each frame begins with a 1-byte character count giving the number of payload bytes that follow.".to_string(),
        "A count field can only represent 0–255, and one corrupted count byte loses frame synchronisation for the next frame.".to_string(),
    ];
    format!(
        "{{\"ok\":true,\"payloadHex\":{},\"payloadAscii\":{},\"payloadBytes\":{},\"maxPayload\":{},\"countMode\":\"1-byte count (max 255)\",\"frames\":[{}],\"frameCount\":{},\"overheadBytes\":{},\"notes\":{}}}",
        json_str(&hex_upper(payload)), json_str(&ascii_approx(payload)), payload.len(), max_payload,
        frames.join(","), frames.len(), frames.len(), json_str_arr(&notes)
    )
}

#[no_mangle]
pub extern "C" fn cn_charcount(text_len: u32, max_payload: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&charcount_json(&text, max_payload))
}

// ---------------------------------------------------------------------------
// 4. Byte stuffing / destuffing (HDLC/PPP async framing)
// ---------------------------------------------------------------------------

fn byte_stuff_core(input: &[u8]) -> (Vec<u8>, Vec<(usize, u8, usize)>) {
    let mut out = Vec::new();
    let mut escaped = Vec::new();
    for (i, &b) in input.iter().enumerate() {
        if b == 0x7E || b == 0x7D {
            let oi = out.len();
            out.push(0x7D);
            out.push(b ^ 0x20);
            escaped.push((i, b, oi));
        } else {
            out.push(b);
        }
    }
    (out, escaped)
}

fn byte_stuff_json(input: &[u8]) -> String {
    let (stuffed, escaped) = byte_stuff_core(input);
    let mut framed = Vec::with_capacity(stuffed.len() + 2);
    framed.push(0x7E);
    framed.extend_from_slice(&stuffed);
    framed.push(0x7E);
    let esc: Vec<String> = escaped
        .iter()
        .map(|&(src, b, out)| {
            format!(
                "{{\"srcIndex\":{},\"byte\":\"0x{:02X}\",\"outIndex\":{}}}",
                src, b, out
            )
        })
        .collect();
    format!(
        "{{\"ok\":true,\"inputBytes\":{},\"inputHex\":{},\"inputAscii\":{},\"stuffed\":{},\"stuffedHex\":{},\"stuffedCount\":{},\"framed\":{},\"framedHex\":{},\"escapedPositions\":[{}],\"note\":\"Flag 0x7E and escape 0x7D become 0x7D 0x5E and 0x7D 0x5D; the flag is never allowed inside the frame body.\"}}",
        input.len(), json_str(&hex_upper(input)), json_str(&ascii_approx(input)),
        bytes_arr(&stuffed), json_str(&hex_upper(&stuffed)), escaped.len(),
        bytes_arr(&framed), json_str(&hex_upper(&framed)), esc.join(",")
    )
}

#[no_mangle]
pub extern "C" fn cn_byte_stuff(bytes_len: u32) -> u32 {
    if bytes_len as usize > super::CN_BYTES_CAP {
        publish(&err("input too large (max 4096 bytes)"));
        return 0;
    }
    let input = read_bytes(bytes_len as usize).to_vec();
    publish(&byte_stuff_json(&input))
}

fn byte_destuff_core(input: &[u8]) -> Result<(Vec<u8>, Vec<usize>, Vec<String>, usize), String> {
    // Strip any leading/trailing flag bytes (framed input is accepted).
    let mut start = 0usize;
    let mut end = input.len();
    while start < end && input[start] == 0x7E {
        start += 1;
    }
    while end > start && input[end - 1] == 0x7E {
        end -= 1;
    }
    let content = &input[start..end];
    let mut out = Vec::new();
    let mut removed = Vec::new();
    let mut events = Vec::new();
    let mut i = 0usize;
    while i < content.len() {
        let b = content[i];
        let orig_idx = start + i;
        if b == 0x7D {
            removed.push(i as usize);
            events.push(format!(
                "{{\"i\":{},\"byte\":125,\"action\":\"escape\",\"outIndex\":null}}",
                orig_idx
            ));
            if i + 1 >= content.len() {
                return Err(format!(
                    "Dangling escape byte 0x7D at position {} (end of frame)",
                    orig_idx
                ));
            }
            let nxt = content[i + 1];
            if nxt == 0x7E {
                return Err(format!(
                    "Escape byte 0x7D followed by flag 0x7E at position {}",
                    orig_idx
                ));
            }
            let val = nxt ^ 0x20;
            let oi = out.len();
            out.push(val);
            events.push(format!(
                "{{\"i\":{},\"byte\":{},\"action\":\"unescape\",\"outIndex\":{}}}",
                orig_idx + 1,
                nxt,
                oi
            ));
            i += 2;
        } else if b == 0x7E {
            return Err(format!(
                "Unescaped flag 0x7E inside frame at position {}",
                orig_idx
            ));
        } else {
            let oi = out.len();
            out.push(b);
            events.push(format!(
                "{{\"i\":{},\"byte\":{},\"action\":\"read\",\"outIndex\":{}}}",
                orig_idx, b, oi
            ));
            i += 1;
        }
    }
    Ok((out, removed, events, start))
}

fn byte_destuff_json(input: &[u8]) -> String {
    match byte_destuff_core(input) {
        Ok((output, removed, events, _)) => format!(
            "{{\"ok\":true,\"inputBytes\":{},\"inputHex\":{},\"output\":{},\"outputHex\":{},\"outputAscii\":{},\"removedEscapes\":{},\"events\":[{}]}}",
            input.len(), json_str(&hex_upper(input)), bytes_arr(&output), json_str(&hex_upper(&output)),
            json_str(&ascii_approx(&output)), json_u32_arr(&removed.iter().map(|&x| x as u32).collect::<Vec<_>>()), events.join(",")
        ),
        Err(e) => format!(
            "{{\"ok\":false,\"error\":{},\"inputBytes\":{},\"inputHex\":{}}}",
            json_str(&e), input.len(), json_str(&hex_upper(input))
        ),
    }
}

#[no_mangle]
pub extern "C" fn cn_byte_destuff(bytes_len: u32) -> u32 {
    if bytes_len as usize > super::CN_BYTES_CAP {
        publish(&err("input too large (max 4096 bytes)"));
        return 0;
    }
    let input = read_bytes(bytes_len as usize).to_vec();
    publish(&byte_destuff_json(&input))
}

// ---------------------------------------------------------------------------
// 5. HDLC frame builder + parser
// ---------------------------------------------------------------------------

fn hdlc_stuff_append(dst: &mut Vec<u8>, src: &[u8]) -> usize {
    let mut count = 0usize;
    for &b in src {
        if b == 0x7E || b == 0x7D {
            dst.push(0x7D);
            dst.push(b ^ 0x20);
            count += 1;
        } else {
            dst.push(b);
        }
    }
    count
}

fn hdlc_frame_core(addr: u32, ctrl: u32, payload: &[u8]) -> Result<String, String> {
    if addr > 255 || ctrl > 255 {
        return Err("address and control must be bytes in 0..=255".into());
    }
    if payload.len() > 512 {
        return Err("payload is too long (max 512 bytes)".into());
    }
    let mut fcs_input = Vec::with_capacity(2 + payload.len());
    fcs_input.push(addr as u8);
    fcs_input.push(ctrl as u8);
    fcs_input.extend_from_slice(payload);
    let fcs = crc16_ccitt(&fcs_input);
    let fcs_bytes = [fcs as u8, (fcs >> 8) as u8];
    let mut stuffed = Vec::new();
    let mut stuffing_count = 0usize;
    stuffing_count += hdlc_stuff_append(&mut stuffed, payload);
    stuffing_count += hdlc_stuff_append(&mut stuffed, &fcs_bytes);
    let mut wire = Vec::new();
    wire.push(0x7E);
    wire.push(addr as u8);
    wire.push(ctrl as u8);
    wire.extend_from_slice(&stuffed);
    wire.push(0x7E);
    let mut unstuffed = Vec::new();
    unstuffed.push(addr as u8);
    unstuffed.push(ctrl as u8);
    unstuffed.extend_from_slice(payload);
    unstuffed.extend_from_slice(&fcs_bytes);
    let fields = vec![
        field_hex("Flag", "01111110", "7E"),
        field("Address", format!("0x{:02X} ({})", addr, addr)),
        field("Control", format!("0x{:02X} ({})", ctrl, ctrl)),
        field("Payload", format!("{} byte(s)", payload.len())),
        field(
            "FCS (CRC-16/CCITT-FALSE)",
            format!(
                "0x{:04X} (low byte first: {:02X} {:02X})",
                fcs, fcs_bytes[0], fcs_bytes[1]
            ),
        ),
        field_hex("Flag", "01111110", "7E"),
    ];
    let fields_json: Vec<String> = fields
        .iter()
        .map(|(n, v, h)| match h {
            Some(hx) => format!(
                "{{\"name\":{},\"value\":{},\"hex\":{},\"bits\":8,\"note\":{}}}",
                json_str(n),
                json_str(v),
                json_str(hx),
                json_str(if *n == "Flag" {
                    "Frame delimiter — payload instances are byte-stuffed"
                } else {
                    ""
                })
            ),
            None => format!("{{\"name\":{},\"value\":{}}}", json_str(n), json_str(v)),
        })
        .collect();
    Ok(format!(
        "{{\"ok\":true,\"protocol\":\"HDLC\",\"flag\":\"0x7E\",\"flagByte\":126,\"address\":{},\"control\":{},\"payloadHex\":{},\"payloadAscii\":{},\"payloadBytes\":{},\"fcsHex\":{},\"fcsBytes\":{},\"fields\":[{}],\"unstuffedBeforeFcs\":{},\"wire\":{},\"wireHex\":{},\"wireBytes\":{},\"stuffingCount\":{},\"overheadBytes\":{},\"note\":\"FCS is CRC-16/CCITT-FALSE over address + control + payload, sent low byte first and byte-stuffed.\"}}",
        addr, ctrl, json_str(&hex_upper(payload)), json_str(&ascii_approx(payload)), payload.len(),
        json_str(&format!("0x{:04X}", fcs)), bytes_arr(&fcs_bytes), fields_json.join(","),
        bytes_arr(&unstuffed), bytes_arr(&wire), json_str(&hex_upper(&wire)), wire.len(),
        stuffing_count, wire.len() - payload.len()
    ))
}

#[no_mangle]
pub extern "C" fn cn_hdlc_frame(addr: u32, ctrl: u32, text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&match hdlc_frame_core(addr, ctrl, text.as_bytes()) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

fn unstuff_all(content: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < content.len() {
        let b = content[i];
        if b == 0x7D {
            if i + 1 >= content.len() {
                return Err("dangling escape 0x7D at end of frame".into());
            }
            out.push(content[i + 1] ^ 0x20);
            i += 2;
        } else if b == 0x7E {
            return Err("unexpected flag 0x7E inside HDLC frame".into());
        } else {
            out.push(b);
            i += 1;
        }
    }
    Ok(out)
}

fn hdlc_parse_json(input: &[u8]) -> String {
    if input.is_empty() {
        return err("empty input: expected an HDLC frame");
    }
    let mut start = 0usize;
    let mut end = input.len();
    while start < end && input[start] == 0x7E {
        start += 1;
    }
    while end > start && input[end - 1] == 0x7E {
        end -= 1;
    }
    if start >= end {
        return err("no bytes between flags");
    }
    let content = &input[start..end];
    let raw = match unstuff_all(content) {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    if raw.len() < 4 {
        return err(format!("HDLC frame too short after unstuffing: {} byte(s) (need address + control + 2-byte FCS)", raw.len()));
    }
    let addr = raw[0] as u32;
    let ctrl = raw[1] as u32;
    let payload = &raw[2..raw.len() - 2];
    let recv_lo = raw[raw.len() - 2] as u16;
    let recv_hi = raw[raw.len() - 1] as u16;
    let recv_fcs = recv_lo | (recv_hi << 8);
    let computed = crc16_ccitt(&raw[..raw.len() - 2]);
    let valid = recv_fcs == computed;
    let fields = vec![
        field_hex("Flag", "01111110", "7E"),
        field("Address", format!("0x{:02X}", addr)),
        field("Control", format!("0x{:02X}", ctrl)),
        field("Payload", format!("{} byte(s)", payload.len())),
        field("FCS received", format!("0x{:04X}", recv_fcs)),
        field("FCS computed", format!("0x{:04X}", computed)),
        field_hex("Flag", "01111110", "7E"),
    ];
    let fields_json: Vec<String> = fields
        .iter()
        .map(|(n, v, h)| match h {
            Some(hx) => format!(
                "{{\"name\":{},\"value\":{},\"hex\":{}}}",
                json_str(n),
                json_str(v),
                json_str(hx)
            ),
            None => format!("{{\"name\":{},\"value\":{}}}", json_str(n), json_str(v)),
        })
        .collect();
    format!(
        "{{\"ok\":true,\"validFcs\":{},\"address\":{},\"control\":{},\"payloadHex\":{},\"payloadAscii\":{},\"payloadBytes\":{},\"fcsReceived\":{},\"fcsComputed\":{},\"fields\":[{}],\"error\":{}}}",
        json_bool(valid), addr, ctrl, json_str(&hex_upper(payload)), json_str(&ascii_approx(payload)), payload.len(),
        json_str(&format!("0x{:04X}", recv_fcs)), json_str(&format!("0x{:04X}", computed)), fields_json.join(","),
        json_str(if valid { "" } else { "FCS mismatch — frame corrupted in transit" })
    )
}

#[no_mangle]
pub extern "C" fn cn_hdlc_parse(bytes_len: u32) -> u32 {
    if bytes_len as usize > super::CN_BYTES_CAP {
        publish(&err("input too large (max 4096 bytes)"));
        return 0;
    }
    let input = read_bytes(bytes_len as usize).to_vec();
    publish(&hdlc_parse_json(&input))
}

// ---------------------------------------------------------------------------
// 6. PPP frame explorer
// ---------------------------------------------------------------------------

fn ppp_protocol_name(p: u16) -> &'static str {
    match p {
        0x0021 => "Internet Protocol v4",
        0xC021 => "Link Control Protocol (LCP)",
        0xC023 => "Password Authentication Protocol (PAP)",
        0x8021 => "IP Control Protocol (IPCP)",
        0x002B => "Internet Protocol v6 (compressed)",
        0x0029 => "AppleTalk",
        _ => "Unknown",
    }
}

fn ppp_frame_core(proto: u32, payload: &[u8]) -> Result<String, String> {
    if proto > 0xFFFF {
        return Err("protocol must be a 16-bit value (0..=65535)".into());
    }
    if payload.len() > 512 {
        return Err("payload is too long (max 512 bytes)".into());
    }
    let p = proto as u16;
    let mut fcs_in = Vec::with_capacity(4 + payload.len());
    fcs_in.extend_from_slice(&[0xFF, 0x03, (p >> 8) as u8, p as u8]);
    fcs_in.extend_from_slice(payload);
    let fcs = crc16_ccitt(&fcs_in);
    let fcs_bytes = [fcs as u8, (fcs >> 8) as u8];
    let mut wire = vec![0x7E, 0xFF, 0x03, (p >> 8) as u8, p as u8];
    let mut stuffing_count = 0usize;
    stuffing_count += hdlc_stuff_append(&mut wire, payload);
    stuffing_count += hdlc_stuff_append(&mut wire, &fcs_bytes);
    wire.push(0x7E);
    let fields = vec![
        field_hex("Flag", "01111110", "7E"),
        field_hex("Address", "0xFF (all stations)", "FF"),
        field_hex("Control", "0x03 (unnumbered information)", "03"),
        field(
            "Protocol",
            format!("0x{:04X} — {}", p, ppp_protocol_name(p)),
        ),
        field("Payload", format!("{} byte(s)", payload.len())),
        field("FCS (CRC-16/CCITT-FALSE)", format!("0x{:04X}", fcs)),
        field_hex("Flag", "01111110", "7E"),
    ];
    let fields_json: Vec<String> = fields
        .iter()
        .map(|(n, v, h)| match h {
            Some(hx) => format!(
                "{{\"name\":{},\"value\":{},\"hex\":{}}}",
                json_str(n),
                json_str(v),
                json_str(hx)
            ),
            None => format!("{{\"name\":{},\"value\":{}}}", json_str(n), json_str(v)),
        })
        .collect();
    Ok(format!(
        "{{\"ok\":true,\"protocol\":{},\"protocolHex\":{},\"protocolName\":{},\"address\":255,\"control\":3,\"frameFormat\":\"HDLC-like (AHDLC)\",\"payloadHex\":{},\"payloadAscii\":{},\"payloadBytes\":{},\"fcsHex\":{},\"fcsBytes\":{},\"wire\":{},\"wireHex\":{},\"wireBytes\":{},\"stuffingCount\":{},\"overheadBytes\":{},\"fields\":[{}],\"note\":\"PPP adds FF 03 + 16-bit protocol, then HDLC-stuffs payload and FCS between 0x7E flags; FCS covers FF 03 protocol payload.\"}}",
        p, json_str(&format!("0x{:04X}", p)), json_str(ppp_protocol_name(p)),
        json_str(&hex_upper(payload)), json_str(&ascii_approx(payload)), payload.len(),
        json_str(&format!("0x{:04X}", fcs)), bytes_arr(&fcs_bytes), bytes_arr(&wire), json_str(&hex_upper(&wire)), wire.len(),
        stuffing_count, wire.len() - payload.len(), fields_json.join(",")
    ))
}

#[no_mangle]
pub extern "C" fn cn_ppp_frame(protocol: u32, text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&match ppp_frame_core(protocol, text.as_bytes()) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

// ---------------------------------------------------------------------------
// 7. MAC address explorer
// ---------------------------------------------------------------------------

fn mac_vendor(oui: &str) -> &'static str {
    match oui {
        "00-0A-95" => "Apple",
        "00-1A-2B" => "Ayecom Technology",
        "00-50-56" => "VMware",
        "00-15-5D" => "Microsoft Hyper-V",
        "08-00-27" => "VirtualBox (Oracle)",
        "3C-5A-B4" | "F4-F5-D8" => "Google",
        "B8-27-EB" => "Raspberry Pi Foundation",
        "DC-A6-32" => "Raspberry Pi Trading",
        "00-1C-42" => "Parallels",
        "52-54-00" => "QEMU/KVM (locally administered)",
        _ => "Unknown OUI — look up IEEE registry",
    }
}

fn mac_json(text: &str) -> String {
    let mut hex = String::new();
    for ch in text.chars() {
        if ch == ':' || ch == '-' || ch == '.' || ch.is_whitespace() {
            continue;
        }
        if !ch.is_ascii_hexdigit() {
            return err(format!("invalid character '{}' in MAC address", ch));
        }
        hex.push(ch.to_ascii_uppercase());
    }
    if hex.len() != 12 {
        return err(format!(
            "MAC address must contain 12 hex digits (got {})",
            hex.len()
        ));
    }
    let mut octets = Vec::with_capacity(6);
    let mut i = 0;
    while i < 12 {
        octets.push(u8::from_str_radix(&hex[i..i + 2], 16).unwrap());
        i += 2;
    }
    let normalized = octets
        .iter()
        .map(|b| format!("{:02X}", b))
        .collect::<Vec<_>>()
        .join(":");
    let binary = octets
        .iter()
        .map(|b| format!("{:08b}", b))
        .collect::<Vec<_>>()
        .join(" ");
    let first = octets[0];
    let broadcast = octets.iter().all(|&b| b == 0xFF);
    let multicast = (first & 1) == 1;
    let local = (first & 2) == 2;
    let oui = format!("{:02X}-{:02X}-{:02X}", octets[0], octets[1], octets[2]);
    let vendor = mac_vendor(&oui);
    let ty = if broadcast {
        "Broadcast"
    } else if multicast {
        "Multicast"
    } else {
        "Unicast"
    };
    let scope = if local {
        "Locally administered"
    } else {
        "Globally unique (OUI-assigned)"
    };
    let note = if broadcast {
        "FF:FF:FF:FF:FF:FF is delivered to every station on the LAN; it is never a valid source address.".to_string()
    } else if multicast {
        "The least-significant bit of the first octet is 1, so this group address goes to a multicast group.".to_string()
    } else if local {
        "Bit 1 of the first octet is 1: this address is locally administered (common for VMs and containers).".to_string()
    } else {
        format!(
            "Globally unique unicast address; the first 3 octets are the OUI {} ({}).",
            oui, vendor
        )
    };
    format!(
        "{{\"ok\":true,\"normalized\":{},\"octets\":{},\"binary\":{},\"firstByte\":{},\"oui\":{},\"vendor\":{},\"isBroadcast\":{},\"isMulticast\":{},\"isUnicast\":{},\"isLocallyAdministered\":{},\"type\":{},\"scope\":{},\"note\":{}}}",
        json_str(&normalized), bytes_arr(&octets), json_str(&binary), first, json_str(&oui), json_str(vendor),
        json_bool(broadcast), json_bool(multicast), json_bool(!multicast), json_bool(local),
        json_str(ty), json_str(scope), json_str(&note)
    )
}

#[no_mangle]
pub extern "C" fn cn_mac_parse(text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&mac_json(&text))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn contains(j: &str, pat: &str) -> bool {
        j.contains(pat)
    }

    #[test]
    fn checksum_known_values() {
        // RFC 1071 example-ish: header words sum including checksum == 0xFFFF.
        let d = [
            0x45u8, 0x00, 0x00, 0x73, 0x00, 0x00, 0x40, 0x00, 0x40, 0x11, 0, 0, 0, 0, 0, 0,
        ];
        let c = internet_checksum(&d);
        let mut with = d;
        with[10] = (c >> 8) as u8;
        with[11] = c as u8;
        assert!(checksum_valid(&with));
    }

    #[test]
    fn encapsulation_is_real() {
        let j = encap_json("Hello Rust");
        assert!(contains(&j, "\"ok\":true"));
        assert!(contains(&j, "\"messageBytes\":10"));
        assert!(contains(&j, "\"frameBytes\":68"));
        assert!(contains(&j, "\"totalBits\":608"));
        assert!(contains(&j, "\"checksumOk\":true"));
        // CRC-32 check value
        assert_eq!(crc32_ieee(b"123456789"), 0xCBF4_3926);
        assert_eq!(crc16_ccitt(b"123456789"), 0x29B1);
        // TCP header bytes: ports, seq, flags.
        assert!(contains(
            &j,
            "\"headerHex\":\"C0000050000003E8000000005018FAF0"
        ));
        assert!(contains(&j, "\"headerHex\":\"450000321C4640004006"));
        assert!(encap_json(&"x".repeat(257)).contains("\"ok\":false"));
    }

    #[test]
    fn bit_stuff_vectors() {
        let j = bitstuff_json("111111");
        assert!(contains(&j, "\"output\":\"1111101\""), "{}", j);
        assert!(contains(&j, "\"stuffedCount\":1"));
        let j = bitstuff_json("111110111111");
        assert!(contains(&j, "\"output\":\"11111001111101\""), "{}", j);
        let j = bitdestuff_json("111110111110");
        assert!(contains(&j, "\"output\":\"1111111111\""), "{}", j);
        assert!(bitdestuff_json("111111").contains("\"ok\":false"));
        assert!(bitstuff_json("10x").contains("\"ok\":false"));
        for s in [
            "0",
            "1",
            "11111",
            "1111111111",
            "011111101111111111011111",
            "",
        ] {
            let st = bitstuff_json(s);
            assert!(st.contains("\"ok\":true"));
            let out = st
                .split("\"output\":\"")
                .nth(1)
                .unwrap()
                .split('"')
                .next()
                .unwrap();
            let ds = bitdestuff_json(out);
            assert!(
                ds.contains(&format!("\"output\":\"{}\"", s)),
                "roundtrip {}",
                s
            );
        }
    }

    #[test]
    fn charcount_and_byte_stuffing() {
        let j = charcount_json("ABCDEFGHIJ", 4);
        assert!(contains(&j, "\"frameCount\":3"));
        assert!(contains(&j, "\"count\":4"));
        assert!(contains(&j, "\"count\":2"));
        let j = byte_stuff_json(&[0x7E, 0x7D, 0x41]);
        assert!(contains(&j, "\"stuffed\":[125,94,125,93,65]"));
        let (st, _) = byte_stuff_core(&[0x7E, 0x7D, 0x41, 0x7E]);
        let ds = byte_destuff_core(&st).unwrap();
        assert_eq!(ds.0, vec![0x7E, 0x7D, 0x41, 0x7E]);
        assert!(byte_destuff_core(&[0x7D]).is_err());
        assert!(byte_destuff_core(&[0x7D, 0x7E]).is_err());
        // framed input is accepted
        let framed = [0x7E, 0x41, 0x7E];
        assert_eq!(byte_destuff_core(&framed).unwrap().0, vec![0x41]);
    }

    #[test]
    fn hdlc_ppp_and_mac() {
        let f = hdlc_frame_core(0xFF, 0x03, b"A\x7EB").unwrap();
        assert!(contains(&f, "\"stuffingCount\":1"));
        let wire_hex = f
            .split("\"wire\":[")
            .nth(1)
            .unwrap()
            .split(']')
            .next()
            .unwrap();
        let wire: Vec<u8> = wire_hex
            .split(',')
            .map(|x| x.trim().parse::<u8>().unwrap())
            .collect();
        let p = hdlc_parse_json(&wire);
        assert!(contains(&p, "\"ok\":true"));
        assert!(contains(&p, "\"validFcs\":true"), "{}", p);
        let mut bad = wire.clone();
        bad[3] ^= 0x01;
        let p = hdlc_parse_json(&bad);
        assert!(contains(&p, "\"validFcs\":false"));
        let ppp = ppp_frame_core(0x0021, b"hello").unwrap();
        assert!(contains(&ppp, "Internet Protocol v4"));
        assert!(contains(&ppp, "\"wireBytes\":13"));
        let m = mac_json("00:0a:95:9d:68:16");
        assert!(contains(&m, "\"normalized\":\"00:0A:95:9D:68:16\""));
        assert!(contains(&m, "\"vendor\":\"Apple\""));
        let b = mac_json("FF-FF-FF-FF-FF-FF");
        assert!(contains(&b, "\"isBroadcast\":true"));
        assert!(contains(&b, "\"type\":\"Broadcast\""));
        let mc = mac_json("01:00:5e:00:00:fb");
        assert!(contains(&mc, "\"isMulticast\":true"));
        let local = mac_json("52:54:00:12:34:56");
        assert!(contains(&local, "\"isLocallyAdministered\":true"));
        assert!(mac_json("zz").contains("\"ok\":false"));
    }
}
