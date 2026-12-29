//! CN module 8: Transport & application layers.
//! TCP handshake / teardown, TCP congestion control (Reno vs Tahoe),
//! a built-in offline DNS zone with CNAME following, a small HTTP/1.1
//! parser/router and a TCP-vs-UDP message timeline.
//!
//! These are clearly educational models: sequence numbers, flags and state
//! names follow the real protocols, but no sockets, kernel or network are used.

use super::{json_bool, json_str, json_str_arr, num, publish, read_text};

fn err(msg: impl Into<String>) -> String {
    format!("{{\"ok\":false,\"error\":{}}}", json_str(&msg.into()))
}

// ===========================================================================
// 1. TCP three-way handshake
// ===========================================================================

fn tcp_handshake_core() -> String {
    const CLIENT_ISN: u32 = 1000;
    const SERVER_ISN: u32 = 5000;
    const CLIENT_PORT: u32 = 49152;
    const SERVER_PORT: u32 = 80;

    struct Seg {
        step: u32,
        t: u32,
        from: &'static str,
        to: &'static str,
        flags: &'static str,
        bits: &'static str,
        seq: u32,
        ack: u32,
        seq_len: u32,
        client_state: &'static str,
        server_state: &'static str,
        detail: String,
    }
    let segs = vec![
        Seg {
            step: 1, t: 0, from: "client", to: "server", flags: "SYN", bits: "0x02",
            seq: CLIENT_ISN, ack: 0, seq_len: 1, client_state: "SYN_SENT", server_state: "LISTEN",
            detail: format!(
                "Client sends SYN with its initial sequence number (ISN) {}. SYN consumes one sequence number, so the client's next sequence number will be {}.",
                CLIENT_ISN,
                CLIENT_ISN + 1
            ),
        },
        Seg {
            step: 2, t: 1, from: "server", to: "client", flags: "SYN, ACK", bits: "0x12",
            seq: SERVER_ISN, ack: CLIENT_ISN + 1, seq_len: 1, client_state: "SYN_SENT", server_state: "SYN_RCVD",
            detail: format!(
                "Server replies SYN+ACK: its own ISN {} and ack={} (client ISN + 1). The server's SYN also consumes one sequence number.",
                SERVER_ISN,
                CLIENT_ISN + 1
            ),
        },
        Seg {
            step: 3, t: 2, from: "client", to: "server", flags: "ACK", bits: "0x10",
            seq: CLIENT_ISN + 1, ack: SERVER_ISN + 1, seq_len: 0, client_state: "ESTABLISHED", server_state: "ESTABLISHED",
            detail: format!(
                "Client acknowledges the server's SYN with ack={} and seq={}. Both endpoints enter ESTABLISHED and may exchange data.",
                SERVER_ISN + 1,
                CLIENT_ISN + 1
            ),
        },
    ];
    let ev_json: Vec<String> = segs
        .iter()
        .map(|s| {
            format!(
                "{{\"step\":{},\"t\":{},\"from\":{},\"to\":{},\"flags\":{},\"flagBits\":{},\"seq\":{},\"ack\":{},\"seqLen\":{},\"clientState\":{},\"serverState\":{},\"detail\":{}}}",
                s.step, s.t, json_str(s.from), json_str(s.to), json_str(s.flags), json_str(s.bits),
                s.seq, s.ack, s.seq_len, json_str(s.client_state), json_str(s.server_state), json_str(&s.detail)
            )
        })
        .collect();
    let notes = vec![
        "Real TCP also negotiates options in the handshake (MSS, window scaling, SACK permitted, timestamps) and chooses random ISNs to avoid old-duplicate confusion; fixed ISNs 1000/5000 are used here for teaching.".to_string(),
        "Sequence number arithmetic is modulo 2^32. An ACK number is always the next byte the sender expects to receive.".to_string(),
        "SYN consumes one sequence number; a pure ACK consumes none. That is why the client's third segment has seq=1001 and the next data byte would also use seq=1001.".to_string(),
    ];
    format!(
        "{{\"ok\":true,\"title\":\"TCP three-way handshake\",\"clientIsn\":{},\"serverIsn\":{},\"events\":[{}],\"sockets\":{{\"client\":{{\"ip\":\"10.0.0.2\",\"port\":{},\"state\":\"ESTABLISHED\"}},\"server\":{{\"ip\":\"10.0.0.5\",\"port\":{},\"state\":\"ESTABLISHED\"}}}},\"nextSeq\":{{\"client\":{},\"server\":{}}},\"nextAck\":{{\"client\":{},\"server\":{}}},\"clientStates\":[\"CLOSED\",\"SYN_SENT\",\"ESTABLISHED\"],\"serverStates\":[\"LISTEN\",\"SYN_RCVD\",\"ESTABLISHED\"],\"summary\":\"Three segments synchronise both directions: SYN (seq 1000) → SYN+ACK (seq 5000, ack 1001) → ACK (seq 1001, ack 5001). Next data byte from the client uses seq 1001; from the server, 5001.\",\"notes\":{}}}",
        CLIENT_ISN, SERVER_ISN, ev_json.join(","), CLIENT_PORT, SERVER_PORT,
        CLIENT_ISN + 1, SERVER_ISN + 1, SERVER_ISN + 1, CLIENT_ISN + 1, json_str_arr(&notes)
    )
}

#[no_mangle]
pub extern "C" fn cn_tcp_handshake() -> u32 {
    publish(&tcp_handshake_core())
}

// ===========================================================================
// 2. TCP connection termination (four-way close)
// ===========================================================================

fn tcp_close_core() -> String {
    // Continuation of the handshake connection: both sides are ESTABLISHED.
    const C_SEQ: u32 = 1001;
    const S_SEQ: u32 = 5001;
    const C_ACK: u32 = 5001;
    const S_ACK: u32 = 1001;

    struct Seg {
        step: u32,
        t: u32,
        from: &'static str,
        to: &'static str,
        flags: &'static str,
        bits: &'static str,
        seq: u32,
        ack: u32,
        seq_len: u32,
        client_state: &'static str,
        server_state: &'static str,
        detail: String,
    }
    let segs = vec![
        Seg {
            step: 1, t: 0, from: "client", to: "server", flags: "FIN, ACK", bits: "0x11",
            seq: C_SEQ, ack: C_ACK, seq_len: 1, client_state: "FIN_WAIT_1", server_state: "ESTABLISHED",
            detail: "Client has no more data to send: it sends FIN+ACK and enters FIN_WAIT_1. FIN consumes one sequence number (1001 → 1002).".into(),
        },
        Seg {
            step: 2, t: 1, from: "server", to: "client", flags: "ACK", bits: "0x10",
            seq: S_SEQ, ack: S_ACK + 1, seq_len: 0, client_state: "FIN_WAIT_2", server_state: "CLOSE_WAIT",
            detail: "Server acknowledges the client's FIN (ack=1002) and enters CLOSE_WAIT. The client enters FIN_WAIT_2 and waits for the server's FIN; the server can still send remaining data in this half-closed state.".into(),
        },
        Seg {
            step: 3, t: 2, from: "server", to: "client", flags: "FIN, ACK", bits: "0x11",
            seq: S_SEQ, ack: S_ACK + 1, seq_len: 1, client_state: "TIME_WAIT", server_state: "LAST_ACK",
            detail: "Server is finished too: it sends FIN+ACK (seq 5001, ack 1002) and enters LAST_ACK. Its FIN consumes one sequence number (5001 → 5002) and the client enters TIME_WAIT.".into(),
        },
        Seg {
            step: 4, t: 3, from: "client", to: "server", flags: "ACK", bits: "0x10",
            seq: C_SEQ + 1, ack: S_SEQ + 1, seq_len: 0, client_state: "TIME_WAIT", server_state: "CLOSED",
            detail: "Client sends the final ACK (seq 1002, ack 5002). The server enters CLOSED on receipt; the client waits 2×MSL in TIME_WAIT before entering CLOSED.".into(),
        },
    ];
    let ev_json: Vec<String> = segs
        .iter()
        .map(|s| {
            format!(
                "{{\"step\":{},\"t\":{},\"from\":{},\"to\":{},\"flags\":{},\"flagBits\":{},\"seq\":{},\"ack\":{},\"seqLen\":{},\"clientState\":{},\"serverState\":{},\"detail\":{}}}",
                s.step, s.t, json_str(s.from), json_str(s.to), json_str(s.flags), json_str(s.bits),
                s.seq, s.ack, s.seq_len, json_str(s.client_state), json_str(s.server_state), json_str(&s.detail)
            )
        })
        .collect();
    let notes = vec![
        "The FIN flag consumes one sequence number just like SYN, which is why the client's final ACK uses seq=1002 and acknowledges the server's FIN with ack=5002.".to_string(),
        "TIME_WAIT lasts 2×MSL (Maximum Segment Lifetime) so delayed duplicates from this connection expire and the final ACK can be retransmitted if lost; in this model the client transitions TIME_WAIT → CLOSED after that wait.".to_string(),
        "A connection can close in three segments if the server has nothing left to send and combines its ACK with its own FIN; the four-segment form shown here is the general case (server in CLOSE_WAIT can still transmit).".to_string(),
        "Either side can start the active close. Here the client is the active closer and the server is the passive closer.".to_string(),
    ];
    format!(
        "{{\"ok\":true,\"title\":\"TCP connection termination (four-way close)\",\"startSeq\":{{\"client\":{},\"server\":{}}},\"events\":[{}],\"clientStates\":[\"ESTABLISHED\",\"FIN_WAIT_1\",\"FIN_WAIT_2\",\"TIME_WAIT\",\"CLOSED\"],\"serverStates\":[\"ESTABLISHED\",\"CLOSE_WAIT\",\"LAST_ACK\",\"CLOSED\"],\"finalStates\":{{\"client\":\"CLOSED (after 2×MSL in TIME_WAIT)\",\"server\":\"CLOSED\"}},\"nextSeq\":{{\"client\":{},\"server\":{}}},\"activeCloser\":\"client\",\"summary\":\"Four segments close both directions independently: FIN from client → ACK from server → FIN from server → ACK from client. Client: FIN_WAIT_1 → FIN_WAIT_2 → TIME_WAIT → CLOSED; server: CLOSE_WAIT → LAST_ACK → CLOSED.\",\"notes\":{}}}",
        C_SEQ, S_SEQ, ev_json.join(","), C_SEQ + 1, S_SEQ + 1, json_str_arr(&notes)
    )
}

#[no_mangle]
pub extern "C" fn cn_tcp_close() -> u32 {
    publish(&tcp_close_core())
}

// ===========================================================================
// 3. TCP congestion control — Reno vs Tahoe (per-RTT teaching model)
// ===========================================================================
//
// Model: cwnd and ssthresh are measured in MSS (segments). Each round is one
// RTT. Initial cwnd = 1, initial ssthresh = 16.
//   * Slow start: cwnd doubles each round; when it reaches ssthresh the next
//     round enters congestion avoidance.
//   * Congestion avoidance: cwnd grows by 1 MSS per round (additive increase).
//   * Timeout: ssthresh = max(floor(cwnd/2), 2), cwnd = 1, slow start restarts.
//   * Triple-duplicate-ACK loss: ssthresh = max(floor(cwnd/2), 2).
//       - Tahoe: cwnd = 1 and slow start restarts (treats loss like a timeout).
//       - Reno: fast retransmit + fast recovery: cwnd = ssthresh + 3; when the
//         next new ACK arrives (next clean round) cwnd deflates to ssthresh
//         and congestion avoidance resumes.
// Bit r of loss_mask / timeout_mask corresponds to round r+1 (bit 0 = round 1).

fn tcp_congestion_core(
    algo: u32,
    rounds: u32,
    loss_mask: u32,
    timeout_mask: u32,
) -> Result<String, String> {
    if algo > 1 {
        return Err("algo must be 0 (Reno) or 1 (Tahoe)".into());
    }
    if rounds == 0 || rounds > 40 {
        return Err("rounds must be between 1 and 40".into());
    }
    if rounds < 32 && (loss_mask >> rounds) != 0 {
        return Err(format!(
            "loss_mask has bits set beyond round {} (bit 0 = round 1)",
            rounds
        ));
    }
    if rounds < 32 && (timeout_mask >> rounds) != 0 {
        return Err(format!(
            "timeout_mask has bits set beyond round {} (bit 0 = round 1)",
            rounds
        ));
    }
    let overlap = loss_mask & timeout_mask;
    if overlap != 0 {
        let r = overlap.trailing_zeros() + 1;
        return Err(format!(
            "round {} cannot be both a triple-duplicate-ACK loss and a timeout",
            r
        ));
    }
    let is_reno = algo == 0;
    let algo_name = if is_reno { "TCP Reno" } else { "TCP Tahoe" };
    let init_cwnd = 1.0f64;
    let init_ssthresh = 16.0f64;
    let mut cwnd = init_cwnd;
    let mut ssthresh = init_ssthresh;
    let mut phase = "slow-start";
    let mut recovering = false;
    let mut trace: Vec<String> = Vec::new();
    let mut series: Vec<f64> = Vec::new();
    let mut loss_rounds: Vec<u32> = Vec::new();
    let mut timeout_rounds: Vec<u32> = Vec::new();
    let mut peak = 0.0f64;
    for r in 1..=rounds {
        let cwnd_start = cwnd;
        let ssthresh_start = ssthresh;
        let phase_start = if recovering { "fast-recovery" } else { phase };
        let loss = (loss_mask >> (r - 1)) & 1 == 1;
        let timeout = (timeout_mask >> (r - 1)) & 1 == 1;
        let mut event = "none";
        let note: String;
        if timeout {
            event = "timeout";
            timeout_rounds.push(r);
            ssthresh = (cwnd_start / 2.0).floor().max(2.0);
            cwnd = 1.0;
            phase = "slow-start";
            recovering = false;
            note = format!(
                "Timeout: ssthresh = max(floor({}/2), 2) = {}; cwnd resets to 1 MSS and slow start restarts.",
                num(cwnd_start), num(ssthresh)
            );
        } else if loss {
            event = "loss";
            loss_rounds.push(r);
            ssthresh = (cwnd_start / 2.0).floor().max(2.0);
            if is_reno {
                cwnd = ssthresh + 3.0;
                recovering = true;
                phase = "fast-recovery";
                note = format!(
                    "Three duplicate ACKs: fast retransmit + fast recovery. ssthresh = {}, cwnd = ssthresh + 3 = {}. The next new ACK deflates cwnd to ssthresh.",
                    num(ssthresh), num(cwnd)
                );
            } else {
                cwnd = 1.0;
                recovering = false;
                phase = "slow-start";
                note = format!(
                    "Three duplicate ACKs: Tahoe treats this like a timeout. ssthresh = {}, cwnd resets to 1 MSS and slow start restarts.",
                    num(ssthresh)
                );
            }
        } else if recovering {
            cwnd = ssthresh;
            recovering = false;
            phase = "congestion-avoidance";
            note = format!(
                "New ACK ends fast recovery: cwnd deflates to ssthresh = {} and congestion avoidance resumes.",
                num(cwnd)
            );
        } else if phase == "slow-start" {
            cwnd = cwnd_start * 2.0;
            if cwnd >= ssthresh {
                cwnd = ssthresh;
                phase = "congestion-avoidance";
                note = format!(
                    "Slow start doubles cwnd per RTT: {} → {} (reaches ssthresh); next round uses congestion avoidance.",
                    num(cwnd_start), num(cwnd)
                );
            } else {
                note = format!(
                    "Slow start doubles cwnd per RTT: {} → {}.",
                    num(cwnd_start),
                    num(cwnd)
                );
            }
        } else {
            cwnd = cwnd_start + 1.0;
            note = format!(
                "Congestion avoidance (additive increase): cwnd grows by 1 MSS per RTT, {} → {}.",
                num(cwnd_start),
                num(cwnd)
            );
        }
        let phase_end = if recovering { "fast-recovery" } else { phase };
        peak = peak.max(cwnd);
        series.push(cwnd);
        trace.push(format!(
            "{{\"round\":{},\"phaseStart\":{},\"phaseEnd\":{},\"cwndStart\":{},\"cwndEnd\":{},\"ssthreshStart\":{},\"ssthreshEnd\":{},\"event\":{},\"note\":{}}}",
            r, json_str(phase_start), json_str(phase_end), num(cwnd_start), num(cwnd),
            num(ssthresh_start), num(ssthresh), json_str(event), json_str(&note)
        ));
    }
    let final_phase = if recovering { "fast-recovery" } else { phase };
    let loss_json = super::json_u32_arr(&loss_rounds);
    let timeout_json = super::json_u32_arr(&timeout_rounds);
    let summary = format!(
        "{}: {} round(s), initial cwnd 1 MSS, ssthresh 16 MSS. Loss rounds: {}; timeout rounds: {}. Final cwnd = {} MSS, ssthresh = {} MSS, phase = {}. Peak cwnd = {} MSS.",
        algo_name, rounds,
        if loss_rounds.is_empty() { "none".to_string() } else { loss_rounds.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(", ") },
        if timeout_rounds.is_empty() { "none".to_string() } else { timeout_rounds.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(", ") },
        num(cwnd), num(ssthresh), final_phase, num(peak)
    );
    let notes = vec![
        "Teaching model: one 'round' is one RTT, cwnd is measured in MSS-sized segments, and loss events are supplied as bitmasks instead of simulating ACK clocks. Real TCP counts bytes, uses delayed ACKs and its Reno fast-recovery exit depends on the ACK that acknowledges new data.".to_string(),
        "Reno vs Tahoe: both halve ssthresh on loss, but Tahoe always returns to slow start (cwnd = 1), whereas Reno uses fast retransmit/fast recovery (cwnd = ssthresh + 3) and then deflates to ssthresh.".to_string(),
        "Timeout always means cwnd = 1 and ssthresh = max(floor(cwnd/2), 2) for both algorithms.".to_string(),
        "Modern stacks add CUBIC (the Linux default since 3.19) and BBR; Reno and Tahoe are taught here because they show the core AIMD ideas clearly.".to_string(),
    ];
    Ok(format!(
        "{{\"ok\":true,\"algo\":{},\"algoName\":{},\"rounds\":{},\"lossMask\":{},\"timeoutMask\":{},\"initial\":{{\"cwnd\":{},\"ssthresh\":{},\"unit\":\"MSS (segments)\"}},\"trace\":[{}],\"cwndSeries\":{},\"lossRounds\":{},\"timeoutRounds\":{},\"final\":{{\"cwnd\":{},\"ssthresh\":{},\"phase\":{}}},\"peakCwnd\":{},\"summary\":{},\"notes\":{}}}",
        algo, json_str(algo_name), rounds, loss_mask, timeout_mask,
        num(init_cwnd), num(init_ssthresh), trace.join(","),
        super::json_f64_arr(&series), loss_json, timeout_json,
        num(cwnd), num(ssthresh), json_str(final_phase), num(peak), json_str(&summary), json_str_arr(&notes)
    ))
}

#[no_mangle]
pub extern "C" fn cn_tcp_congestion(
    algo: u32,
    rounds: u32,
    loss_mask: u32,
    timeout_mask: u32,
) -> u32 {
    publish(
        &match tcp_congestion_core(algo, rounds, loss_mask, timeout_mask) {
            Ok(j) => j,
            Err(e) => err(e),
        },
    )
}

// ===========================================================================
// 4. DNS resolution — built-in offline teaching zone
// ===========================================================================

struct Rr {
    name: &'static str,
    rtype: &'static str,
    ttl: u32,
    data: &'static str,
}

const KNOWN_ZONES: [&str; 3] = ["ace.edu", "example.com", "example.org"];

// Addresses use documentation-only ranges: 203.0.113.0/24 (RFC 5737),
// 192.0.2.0/24 (RFC 5737) and 2001:db8::/32 (RFC 3849).
const DNS_ZONE: &[Rr] = &[
    // ace.edu
    Rr {
        name: "ace.edu",
        rtype: "A",
        ttl: 3600,
        data: "203.0.113.10",
    },
    Rr {
        name: "ace.edu",
        rtype: "AAAA",
        ttl: 3600,
        data: "2001:db8:ace::10",
    },
    Rr {
        name: "ace.edu",
        rtype: "NS",
        ttl: 86400,
        data: "ns1.ace.edu",
    },
    Rr {
        name: "ace.edu",
        rtype: "MX",
        ttl: 3600,
        data: "10 mail.ace.edu",
    },
    Rr {
        name: "ace.edu",
        rtype: "TXT",
        ttl: 3600,
        data: "v=spf1 -all",
    },
    Rr {
        name: "www.ace.edu",
        rtype: "CNAME",
        ttl: 300,
        data: "ace.edu",
    },
    Rr {
        name: "portal.ace.edu",
        rtype: "CNAME",
        ttl: 300,
        data: "www.ace.edu",
    },
    Rr {
        name: "ns1.ace.edu",
        rtype: "A",
        ttl: 86400,
        data: "203.0.113.11",
    },
    Rr {
        name: "mail.ace.edu",
        rtype: "A",
        ttl: 3600,
        data: "203.0.113.12",
    },
    // example.com
    Rr {
        name: "example.com",
        rtype: "A",
        ttl: 3600,
        data: "192.0.2.10",
    },
    Rr {
        name: "example.com",
        rtype: "AAAA",
        ttl: 3600,
        data: "2001:db8::10",
    },
    Rr {
        name: "example.com",
        rtype: "NS",
        ttl: 86400,
        data: "ns1.example.com",
    },
    Rr {
        name: "example.com",
        rtype: "MX",
        ttl: 3600,
        data: "10 mail.example.com",
    },
    Rr {
        name: "example.com",
        rtype: "TXT",
        ttl: 3600,
        data: "v=spf1 -all",
    },
    Rr {
        name: "www.example.com",
        rtype: "CNAME",
        ttl: 300,
        data: "example.com",
    },
    Rr {
        name: "api.example.com",
        rtype: "CNAME",
        ttl: 300,
        data: "example.com",
    },
    Rr {
        name: "ns1.example.com",
        rtype: "A",
        ttl: 86400,
        data: "192.0.2.53",
    },
    Rr {
        name: "mail.example.com",
        rtype: "A",
        ttl: 3600,
        data: "192.0.2.25",
    },
    // example.org
    Rr {
        name: "example.org",
        rtype: "A",
        ttl: 3600,
        data: "192.0.2.20",
    },
    Rr {
        name: "example.org",
        rtype: "AAAA",
        ttl: 3600,
        data: "2001:db8::20",
    },
    Rr {
        name: "example.org",
        rtype: "NS",
        ttl: 86400,
        data: "ns1.example.org",
    },
    Rr {
        name: "example.org",
        rtype: "MX",
        ttl: 3600,
        data: "10 mail.example.org",
    },
    Rr {
        name: "example.org",
        rtype: "TXT",
        ttl: 3600,
        data: "v=spf1 -all",
    },
    Rr {
        name: "www.example.org",
        rtype: "CNAME",
        ttl: 300,
        data: "example.org",
    },
    Rr {
        name: "blog.example.org",
        rtype: "CNAME",
        ttl: 300,
        data: "www.example.org",
    },
    Rr {
        name: "ns1.example.org",
        rtype: "A",
        ttl: 86400,
        data: "192.0.2.54",
    },
    Rr {
        name: "mail.example.org",
        rtype: "A",
        ttl: 3600,
        data: "192.0.2.26",
    },
];

fn normalize_domain(raw: &str) -> Result<String, String> {
    let mut s = raw.trim().to_ascii_lowercase();
    if s.is_empty() {
        return Err("enter a domain name to resolve, e.g. www.ace.edu A".into());
    }
    while s.ends_with('.') {
        s.pop();
    }
    if s.is_empty() {
        return Err("root (.) queries are not supported; enter a name such as www.ace.edu".into());
    }
    if s.len() > 253 {
        return Err("domain name is too long (max 253 characters)".into());
    }
    for label in s.split('.') {
        if label.is_empty() {
            return Err("domain name has an empty label (consecutive dots)".into());
        }
        if label.len() > 63 {
            return Err(format!("label '{}' is longer than 63 characters", label));
        }
        if !label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            return Err(format!(
                "invalid character in label '{}' — use ASCII letters, digits and '-' only (IDNs are not supported in this offline resolver)",
                label
            ));
        }
        if label.starts_with('-') || label.ends_with('-') {
            return Err(format!("label '{}' cannot start or end with '-'", label));
        }
    }
    Ok(s)
}

fn known_zone_of(name: &str) -> Option<&'static str> {
    for z in KNOWN_ZONES {
        if name == z || name.ends_with(&format!(".{}", z)) {
            return Some(z);
        }
    }
    None
}

fn dns_notes() -> String {
    let notes = vec![
        "Offline resolver: the built-in zone only contains ace.edu, example.com and example.org (and names below them). No network request is made.".to_string(),
        "Addresses use reserved documentation ranges (203.0.113.0/24, 192.0.2.0/24 and 2001:db8::/32) instead of live public servers.".to_string(),
        "A real resolver starts from root hints, asks a TLD server, follows referrals to the authoritative server and caches each RRset for its TTL; here the zone is local.".to_string(),
        "NXDOMAIN (RCODE 3) means the name does not exist; NODATA (RCODE 0 with zero answers) means the name exists but has no records of the requested type.".to_string(),
        "A CNAME cannot coexist with other record types at the same name. A/AAAA/MX/NS/TXT queries follow the alias chain; a CNAME query returns just the alias record.".to_string(),
    ];
    json_str_arr(&notes)
}

fn dns_response(
    name: &str,
    qtype: &str,
    zone: Option<&str>,
    status: &str,
    status_code: u32,
    nxdomain: bool,
    nodata: bool,
    canonical: Option<&str>,
    chain: &[String],
    answers: &[&Rr],
    steps: &[String],
    explanation: &str,
) -> String {
    let ans_json: Vec<String> = answers
        .iter()
        .map(|r| {
            format!(
                "{{\"name\":{},\"type\":{},\"ttl\":{},\"data\":{}}}",
                json_str(r.name),
                json_str(r.rtype),
                r.ttl,
                json_str(r.data)
            )
        })
        .collect();
    let zone_json = match zone {
        Some(z) => json_str(z),
        None => "null".to_string(),
    };
    let canon_json = match canonical {
        Some(c) => json_str(c),
        None => "null".to_string(),
    };
    format!(
        "{{\"ok\":true,\"query\":{{\"name\":{},\"type\":{}}},\"zone\":{},\"canonical\":{},\"status\":{},\"statusCode\":{},\"nxdomain\":{},\"nodata\":{},\"answerCount\":{},\"cnameChain\":{},\"answers\":[{}],\"steps\":{},\"explanation\":{},\"knownZones\":{},\"notes\":{}}}",
        json_str(name), json_str(qtype), zone_json, canon_json, json_str(status), status_code,
        json_bool(nxdomain), json_bool(nodata), answers.len(), json_str_arr(chain),
        ans_json.join(","), json_str_arr(steps), json_str(explanation),
        json_str_arr(&KNOWN_ZONES.iter().map(|s| s.to_string()).collect::<Vec<_>>()), dns_notes()
    )
}

fn dns_resolve_core(text: &str) -> Result<String, String> {
    let raw = text.trim();
    if raw.is_empty() {
        return Err("enter a domain name to resolve, e.g. www.ace.edu A".into());
    }
    let parts: Vec<&str> = raw
        .split(|c: char| c.is_whitespace() || c == ',')
        .filter(|s| !s.is_empty())
        .collect();
    if parts.len() > 2 {
        return Err("expected: <domain> [A|AAAA|CNAME|MX|NS|TXT]".into());
    }
    let name = normalize_domain(parts[0])?;
    let qtype = if parts.len() == 2 {
        parts[1].to_ascii_uppercase()
    } else {
        "A".to_string()
    };
    const TYPES: [&str; 6] = ["A", "AAAA", "CNAME", "MX", "NS", "TXT"];
    if !TYPES.contains(&qtype.as_str()) {
        return Err(format!(
            "unsupported record type '{}' (use A, AAAA, CNAME, MX, NS or TXT)",
            parts[1]
        ));
    }

    let mut steps: Vec<String> = Vec::new();
    steps.push(format!(
        "Build query: {} {} (recursion desired)",
        name, qtype
    ));

    let zone = match known_zone_of(&name) {
        Some(z) => z,
        None => {
            steps.push("Check built-in zones: no zone matches this name".to_string());
            steps.push("Return NXDOMAIN (RCODE 3)".to_string());
            let explanation = format!(
                "NXDOMAIN: {} is not in the built-in offline teaching zone, which only knows ace.edu, example.com and example.org. A real resolver would ask root/TLD/authoritative servers, but this lab sends no network requests.",
                name
            );
            return Ok(dns_response(
                &name,
                &qtype,
                None,
                "NXDOMAIN",
                3,
                true,
                false,
                None,
                &[],
                &[],
                &steps,
                &explanation,
            ));
        }
    };
    steps.push(format!("Built-in zone matched: {}", zone));

    let name_exists = DNS_ZONE.iter().any(|r| r.name == name);
    if !name_exists {
        steps.push(format!(
            "Look up {} in zone {}: no records — the name does not exist",
            name, zone
        ));
        steps.push("Return NXDOMAIN (RCODE 3)".to_string());
        let explanation = format!(
            "NXDOMAIN: {} does not exist in the {} teaching zone. Either the name is misspelled or the zone has no such host.",
            name, zone
        );
        return Ok(dns_response(
            &name,
            &qtype,
            Some(zone),
            "NXDOMAIN",
            3,
            true,
            false,
            None,
            &[],
            &[],
            &steps,
            &explanation,
        ));
    }

    let mut answers: Vec<&Rr> = Vec::new();
    let mut chain: Vec<String> = vec![name.clone()];
    let mut cur = name.clone();
    let mut nodata = false;
    let canonical_opt: Option<String>;

    loop {
        if chain.len() > 10 {
            return Err("CNAME chain is too long (possible loop in the built-in zone)".into());
        }
        let cname = DNS_ZONE
            .iter()
            .find(|r| r.name == cur && r.rtype == "CNAME");
        if qtype == "CNAME" {
            if let Some(c) = cname {
                answers.push(c);
                canonical_opt = Some(c.data.to_string());
                steps.push(format!(
                    "{} has a CNAME record → {} (TTL {}). The query type is CNAME, so the resolver returns the alias record without following it.",
                    cur, c.data, c.ttl
                ));
            } else {
                nodata = true;
                canonical_opt = Some(cur.clone());
                steps.push(format!(
                    "{} exists but has no CNAME record — it is a canonical name (NODATA)",
                    cur
                ));
            }
            break;
        }
        if let Some(c) = cname {
            answers.push(c);
            steps.push(format!(
                "{} is an alias: CNAME → {} (TTL {}); follow the alias and restart the query for {}",
                cur, c.data, c.ttl, c.data
            ));
            chain.push(c.data.to_string());
            cur = c.data.to_string();
            continue;
        }
        // cur is not an alias: collect matching records.
        if !DNS_ZONE.iter().any(|r| r.name == cur) {
            steps.push(format!(
                "Followed alias target {} does not exist in the zone — NXDOMAIN",
                cur
            ));
            let explanation = format!(
                "NXDOMAIN: the alias chain led to {}, which has no records in the {} teaching zone.",
                cur, zone
            );
            return Ok(dns_response(
                &name,
                &qtype,
                Some(zone),
                "NXDOMAIN",
                3,
                true,
                false,
                None,
                &chain,
                &[],
                &steps,
                &explanation,
            ));
        }
        canonical_opt = Some(cur.clone());
        let matched: Vec<&Rr> = DNS_ZONE
            .iter()
            .filter(|r| r.name == cur && r.rtype == qtype.as_str())
            .collect();
        if matched.is_empty() {
            nodata = true;
            steps.push(format!(
                "{} exists but has no {} records (NODATA: NOERROR with an empty answer)",
                cur, qtype
            ));
        } else {
            for m in &matched {
                answers.push(m);
                steps.push(format!(
                    "{} has {} record → {} (TTL {})",
                    cur, qtype, m.data, m.ttl
                ));
            }
        }
        break;
    }

    steps.push(format!(
        "Return NOERROR (RCODE 0) with {} answer record(s)",
        answers.len()
    ));
    let canonical = canonical_opt.unwrap_or_else(|| name.clone());
    let explanation = if nodata {
        format!(
            "NOERROR with no answers (NODATA): {} exists in {} but has no {} records.",
            canonical, zone, qtype
        )
    } else if chain.len() > 1 {
        format!(
            "{} resolved through a CNAME chain ({}). The final name {} returned {} {} record(s): {}.",
            name,
            chain.join(" → "),
            canonical,
            answers.len(),
            qtype,
            answers.iter().map(|r| r.data).collect::<Vec<_>>().join(", ")
        )
    } else {
        format!(
            "{} resolved in zone {} to {} {} record(s): {}.",
            name,
            zone,
            answers.len(),
            qtype,
            answers
                .iter()
                .map(|r| r.data)
                .collect::<Vec<_>>()
                .join(", ")
        )
    };
    Ok(dns_response(
        &name,
        &qtype,
        Some(zone),
        "NOERROR",
        0,
        false,
        nodata,
        Some(&canonical),
        &chain,
        &answers,
        &steps,
        &explanation,
    ))
}

#[no_mangle]
pub extern "C" fn cn_dns_resolve(text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&match dns_resolve_core(&text) {
        Ok(j) => j,
        Err(e) => err(e),
    })
}

// ===========================================================================
// 5. HTTP/1.1 request parser + tiny router
// ===========================================================================

fn status_text(code: u32) -> &'static str {
    match code {
        200 => "OK",
        301 => "Moved Permanently",
        400 => "Bad Request",
        404 => "Not Found",
        405 => "Method Not Allowed",
        _ => "Unknown",
    }
}

fn html_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

fn percent_decode(s: &str) -> Result<String, String> {
    let b = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(b.len());
    let mut i = 0usize;
    while i < b.len() {
        if b[i] == b'%' {
            if i + 2 >= b.len() {
                return Err(format!("invalid percent-encoding at the end of '{}'", s));
            }
            let hi = (b[i + 1] as char).to_digit(16);
            let lo = (b[i + 2] as char).to_digit(16);
            match (hi, lo) {
                (Some(h), Some(l)) => {
                    out.push((h * 16 + l) as u8);
                    i += 3;
                }
                _ => {
                    return Err(format!(
                        "invalid percent-encoding '%{}{}' in path",
                        b[i + 1] as char,
                        b[i + 2] as char
                    ))
                }
            }
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "percent-decoded path is not valid UTF-8".to_string())
}

fn finalize_http_response(
    status: u32,
    content_type: &str,
    extras: &[(&str, String)],
    body: &str,
) -> String {
    let mut headers: Vec<(String, String)> = vec![
        ("Server".to_string(), "RustRush-CNLab/1.0".to_string()),
        ("Content-Type".to_string(), content_type.to_string()),
        ("Content-Length".to_string(), body.len().to_string()),
    ];
    for (k, v) in extras {
        headers.push((k.to_string(), v.clone()));
    }
    headers.push(("Connection".to_string(), "close".to_string()));
    let text = status_text(status);
    let mut raw = format!("HTTP/1.1 {} {}\r\n", status, text);
    for (k, v) in &headers {
        raw.push_str(&format!("{}: {}\r\n", k, v));
    }
    raw.push_str("\r\n");
    raw.push_str(body);
    let hdr_json: Vec<String> = headers
        .iter()
        .map(|(k, v)| format!("{{\"name\":{},\"value\":{}}}", json_str(k), json_str(v)))
        .collect();
    format!(
        "{{\"httpVersion\":\"HTTP/1.1\",\"status\":{},\"statusText\":{},\"headers\":[{}],\"body\":{},\"bodyBytes\":{},\"raw\":{},\"rawBytes\":{}}}",
        status, json_str(text), hdr_json.join(","), json_str(body), body.len(), json_str(&raw), raw.len()
    )
}

struct HttpReq {
    method: String,
    target: String,
    path: String,
    query: Option<String>,
    version: String,
    headers: Vec<(String, String)>,
    body: String,
}

impl HttpReq {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }
    fn json(&self) -> String {
        let hdrs: Vec<String> = self
            .headers
            .iter()
            .map(|(k, v)| format!("{{\"name\":{},\"value\":{}}}", json_str(k), json_str(v)))
            .collect();
        let q = match &self.query {
            Some(q) => json_str(q),
            None => "null".to_string(),
        };
        format!(
            "{{\"method\":{},\"target\":{},\"path\":{},\"query\":{},\"version\":{},\"headers\":[{}],\"headerCount\":{},\"body\":{},\"bodyBytes\":{}}}",
            json_str(&self.method), json_str(&self.target), json_str(&self.path), q, json_str(&self.version),
            hdrs.join(","), self.headers.len(), json_str(&self.body), self.body.len()
        )
    }
}

fn parse_http_request(raw: &str) -> Result<HttpReq, String> {
    if raw.trim().is_empty() {
        return Err(
            "empty request: send something like 'GET / HTTP/1.1' with a Host header".into(),
        );
    }
    let (head, body_raw): (&str, &str) = if let Some(pos) = raw.find("\r\n\r\n") {
        (&raw[..pos], &raw[pos + 4..])
    } else if let Some(pos) = raw.find("\n\n") {
        (&raw[..pos], &raw[pos + 2..])
    } else {
        (raw, "")
    };
    let mut lines = head.split('\n').map(|l| l.trim_end_matches('\r'));
    let first = lines.next().unwrap_or("").trim();
    if first.is_empty() {
        return Err("Malformed request line: the request starts with a blank line".into());
    }
    let parts: Vec<&str> = first.split_whitespace().collect();
    if parts.len() != 3 {
        return Err(format!(
            "Malformed request line '{}': expected exactly 3 parts — METHOD SP /path SP HTTP/1.1",
            first
        ));
    }
    let (method_raw, target_raw, version_raw) = (parts[0], parts[1], parts[2]);
    if !method_raw.chars().all(|c| c.is_ascii_alphabetic()) {
        return Err(format!(
            "Invalid HTTP method '{}': methods are alphabetic tokens such as GET or POST",
            method_raw
        ));
    }
    if method_raw != method_raw.to_ascii_uppercase() {
        return Err(format!(
            "Invalid HTTP method '{}': methods are case-sensitive and uppercase (use '{}')",
            method_raw,
            method_raw.to_ascii_uppercase()
        ));
    }
    if !target_raw.starts_with('/') {
        return Err(format!(
            "Invalid request target '{}': expected an origin-form path starting with '/'",
            target_raw
        ));
    }
    if version_raw != "HTTP/1.1" && version_raw != "HTTP/1.0" {
        return Err(format!(
            "Unsupported HTTP version '{}': this toy server accepts HTTP/1.1 and HTTP/1.0",
            version_raw
        ));
    }
    let (raw_path, query) = match target_raw.split_once('?') {
        Some((p, q)) => (p, Some(q.to_string())),
        None => (target_raw, None),
    };
    let path = percent_decode(raw_path)?;

    let mut headers: Vec<(String, String)> = Vec::new();
    for (idx, line) in lines.enumerate() {
        let line = line.trim_end();
        if line.trim().is_empty() {
            continue;
        }
        let (name, value) = match line.split_once(':') {
            Some((n, v)) => (n.trim(), v.trim()),
            None => {
                return Err(format!(
                    "Malformed header on line {}: '{}' (expected 'Name: value')",
                    idx + 2,
                    line
                ))
            }
        };
        if name.is_empty()
            || !name
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err(format!(
                "Invalid header name '{}' on line {}",
                name,
                idx + 2
            ));
        }
        headers.push((name.to_string(), value.to_string()));
    }

    let cl_header = headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case("content-length"))
        .map(|(_, v)| v.clone());
    let body: String = if let Some(cl_raw) = cl_header {
        let cl: usize = cl_raw.trim().parse().map_err(|_| {
            format!(
                "Invalid Content-Length value '{}': expected a non-negative integer",
                cl_raw
            )
        })?;
        if cl > 1_000_000 {
            return Err(
                "Content-Length is too large for this teaching server (max 1,000,000 bytes)".into(),
            );
        }
        let body_bytes = body_raw.as_bytes();
        if body_bytes.len() < cl {
            return Err(format!(
                "Incomplete body: Content-Length is {} byte(s) but only {} byte(s) were received",
                cl,
                body_bytes.len()
            ));
        }
        String::from_utf8_lossy(&body_bytes[..cl]).into_owned()
    } else {
        body_raw.to_string()
    };

    Ok(HttpReq {
        method: method_raw.to_string(),
        target: target_raw.to_string(),
        path,
        query,
        version: version_raw.to_string(),
        headers,
        body,
    })
}

fn http_core(raw: &str) -> String {
    let notes = vec![
        "Teaching HTTP/1.1 server: one request per connection (Connection: close), no chunked transfer encoding, no keep-alive, no cookies, no caching and no TLS.".to_string(),
        "HTTPS = HTTP over TLS: the HTTP messages are the same, but they travel inside an encrypted, integrity-protected TLS session (TLS 1.3 handshake + server certificate), so eavesdroppers see neither headers nor body.".to_string(),
        "Status classes: 2xx success, 3xx redirection, 4xx client error (400 malformed syntax, 404 unknown path, 405 known path but wrong method), 5xx server error.".to_string(),
        "Header names are case-insensitive; the parser, percent-decoder and router are written in Rust compiled to WebAssembly and run entirely in your browser — nothing is sent over the network.".to_string(),
    ];
    let notes_json = json_str_arr(&notes);
    let req = match parse_http_request(raw) {
        Ok(r) => r,
        Err(msg) => {
            let body = format!(
                "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>400 Bad Request</title></head><body><h1>400 Bad Request</h1><p>{}</p></body></html>",
                html_escape(&msg)
            );
            let resp = finalize_http_response(400, "text/html; charset=utf-8", &[], &body);
            let steps = vec![
                format!("Received {} byte(s)", raw.len()),
                format!("Parse failed: {}", msg),
                "Built 400 Bad Request response".to_string(),
            ];
            let explanation = format!("400 Bad Request: {}. The server could not parse the request, so no route was evaluated.", msg);
            return format!(
                "{{\"ok\":true,\"request\":null,\"parseError\":{},\"route\":null,\"response\":{},\"steps\":{},\"explanation\":{},\"notes\":{}}}",
                json_str(&msg), resp, json_str_arr(&steps), json_str(&explanation), notes_json
            );
        }
    };

    let mut steps: Vec<String> = Vec::new();
    steps.push(format!("Received {} byte(s) of request data", raw.len()));
    steps.push(format!(
        "Parsed request line: {} {} {}",
        req.method, req.target, req.version
    ));
    steps.push(format!(
        "Parsed {} header(s){}",
        req.headers.len(),
        if req.headers.is_empty() {
            " (none)".to_string()
        } else {
            format!(
                ": {}",
                req.headers
                    .iter()
                    .map(|(k, _)| k.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        }
    ));
    if req.query.is_some() {
        steps.push(format!(
            "Split target into path '{}' and query '{}'",
            req.path,
            req.query.as_deref().unwrap_or("")
        ));
    }
    if req.header("host").is_none() && req.version == "HTTP/1.1" {
        steps.push("Note: HTTP/1.1 normally requires a Host header; this teaching server is lenient and accepts the request without one".to_string());
    }

    let allowed: &[&str] = match req.path.as_str() {
        "/" | "/index.html" => &["GET"],
        "/about" => &["GET"],
        "/api/status" => &["GET"],
        "/echo" => &["GET", "POST"],
        "/old" => &["GET"],
        _ => &[],
    };
    let route_label = match req.path.as_str() {
        "/" | "/index.html" => Some("/"),
        "/about" => Some("/about"),
        "/api/status" => Some("/api/status"),
        "/echo" => Some("/echo"),
        "/old" => Some("/old"),
        _ => None,
    };
    let (status, resp, route_json, explanation): (u32, String, String, String) = if route_label
        .is_none()
    {
        steps.push(format!(
            "No route matches path '{}' → 404 Not Found",
            req.path
        ));
        let body = format!(
            "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>404 Not Found</title></head><body><h1>404 Not Found</h1><p>No route matches <code>{}</code>.</p><p>Try <a href=\"/\">/</a>, <a href=\"/about\">/about</a>, <a href=\"/api/status\">/api/status</a>, <a href=\"/echo\">/echo</a> or <a href=\"/old\">/old</a>.</p></body></html>",
            html_escape(&req.path)
        );
        let resp = finalize_http_response(404, "text/html; charset=utf-8", &[], &body);
        steps.push("Built 404 Not Found response".to_string());
        (
            404,
            resp,
            "null".to_string(),
            format!("404 Not Found: no route is registered for {}.", req.path),
        )
    } else if !allowed.contains(&req.method.as_str()) {
        let allow = allowed.join(", ");
        steps.push(format!(
            "Path '{}' exists but method {} is not allowed (Allow: {}) → 405 Method Not Allowed",
            req.path, req.method, allow
        ));
        let body = format!(
            "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>405 Method Not Allowed</title></head><body><h1>405 Method Not Allowed</h1><p>{} is not allowed for <code>{}</code>. Allowed: {}.</p></body></html>",
            html_escape(&req.method),
            html_escape(&req.path),
            html_escape(&allow)
        );
        let resp = finalize_http_response(
            405,
            "text/html; charset=utf-8",
            &[("Allow", allow.clone())],
            &body,
        );
        steps.push(format!(
            "Built 405 Method Not Allowed response (Allow: {})",
            allow
        ));
        (
            405,
            resp,
            json_str(route_label.unwrap_or("")),
            format!("405 Method Not Allowed: {} exists, but {} is not supported — allowed method(s): {}.", req.path, req.method, allow),
        )
    } else {
        let route = route_label.unwrap_or("/");
        steps.push(format!(
            "Route matched: {} {} → {} handler",
            req.method, route, route
        ));
        let (resp, explanation, step): (String, String, String) = match route {
            "/" => {
                let body = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>RustRush CN Lab</title></head><body><h1>RustRush CN Lab — toy HTTP server</h1><p>This HTML was generated by a router written in Rust and compiled to WebAssembly.</p><ul><li><a href=\"/about\">/about</a> — text/html</li><li><a href=\"/api/status\">/api/status</a> — application/json</li><li><a href=\"/echo?name=srikar\">/echo?name=srikar</a> — echoes the query string</li><li><a href=\"/old\">/old</a> — 301 redirect</li></ul></body></html>";
                (
                    finalize_http_response(200, "text/html; charset=utf-8", &[], body),
                    "200 OK: GET / served the index page (text/html).".to_string(),
                    "Built 200 OK response with an HTML body".to_string(),
                )
            }
            "/about" => {
                let body = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>About — RustRush CN Lab</title></head><body><h1>About</h1><p>This page is produced by a real HTTP/1.1 parser and router in Rust (WebAssembly). Every request, status line and header you see is computed locally in your browser.</p><p>Try sending POST to this path from the request editor to see a 405 with an Allow header.</p></body></html>";
                (
                    finalize_http_response(200, "text/html; charset=utf-8", &[], body),
                    "200 OK: GET /about served the About page (text/html).".to_string(),
                    "Built 200 OK response with an HTML body".to_string(),
                )
            }
            "/api/status" => {
                let body = "{\"status\":\"ok\",\"service\":\"rustrush-cn-lab\",\"method\":\"GET\",\"path\":\"/api/status\",\"uptime\":\"teaching-only\"}";
                (
                    finalize_http_response(200, "application/json", &[], body),
                    "200 OK: GET /api/status returned JSON with Content-Type: application/json."
                        .to_string(),
                    format!("Built 200 OK response with a {} byte JSON body", body.len()),
                )
            }
            "/echo" => {
                if req.method == "POST" {
                    let body = req.body.clone();
                    (
                        finalize_http_response(200, "text/plain; charset=utf-8", &[], &body),
                        format!(
                            "200 OK: POST /echo sent back the {} byte request body unchanged.",
                            body.len()
                        ),
                        format!("Echoed the request body ({} byte(s))", body.len()),
                    )
                } else {
                    let body = match &req.query {
                        Some(q) if !q.is_empty() => format!("Echo query: {}", q),
                        _ => "Echo query: (none)".to_string(),
                    };
                    (
                        finalize_http_response(200, "text/plain; charset=utf-8", &[], &body),
                        "200 OK: GET /echo sent back the raw query string from the request target."
                            .to_string(),
                        format!(
                            "Echoed the query string: '{}'",
                            req.query.as_deref().unwrap_or("")
                        ),
                    )
                }
            }
            _ => {
                // "/old"
                let body = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Moved Permanently</title></head><body><h1>301 Moved Permanently</h1><p>This page has moved to <a href=\"/\">/</a>.</p></body></html>";
                (
                    finalize_http_response(
                        301,
                        "text/html; charset=utf-8",
                        &[("Location", "/".to_string())],
                        body,
                    ),
                    "301 Moved Permanently: GET /old redirects the client to / via the Location header. The client must issue a new request to the new URL.".to_string(),
                    "Built 301 response with Location: /".to_string(),
                )
            }
        };
        let code = if route == "/old" { 301 } else { 200 };
        steps.push(step);
        (code, resp, json_str(route), explanation)
    };
    let _ = status;

    format!(
        "{{\"ok\":true,\"request\":{},\"parseError\":null,\"route\":{},\"response\":{},\"steps\":{},\"explanation\":{},\"notes\":{}}}",
        req.json(), route_json, resp, json_str_arr(&steps), json_str(&explanation), notes_json
    )
}

#[no_mangle]
pub extern "C" fn cn_http(text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&http_core(&text))
}

// ===========================================================================
// 6. TCP vs UDP socket timeline
// ===========================================================================

fn socket_sim_core(proto: u32, n_msgs: u32) -> Result<String, String> {
    if proto > 1 {
        return Err("proto must be 0 (UDP) or 1 (TCP)".into());
    }
    if n_msgs == 0 || n_msgs > 8 {
        return Err("n_msgs must be between 1 and 8".into());
    }
    const PAYLOAD: u32 = 10;
    let is_tcp = proto == 1;
    let mut events: Vec<String> = Vec::new();
    let mut push = |from: &str,
                    to: &str,
                    kind: &str,
                    msg: Option<u32>,
                    flags: Option<&str>,
                    seq: Option<u32>,
                    ack: Option<u32>,
                    detail: String| {
        let t = events.len() as u32;
        let m = msg
            .map(|v| v.to_string())
            .unwrap_or_else(|| "null".to_string());
        let f = flags.map(json_str).unwrap_or_else(|| "null".to_string());
        let s = seq
            .map(|v| v.to_string())
            .unwrap_or_else(|| "null".to_string());
        let a = ack
            .map(|v| v.to_string())
            .unwrap_or_else(|| "null".to_string());
        events.push(format!(
            "{{\"t\":{},\"from\":{},\"to\":{},\"kind\":{},\"msg\":{},\"flags\":{},\"seq\":{},\"ack\":{},\"detail\":{}}}",
            t, json_str(from), json_str(to), json_str(kind), m, f, s, a, json_str(&detail)
        ));
    };

    let (handshake_events, data_events, teardown_events, payload_bytes, header_bytes, total_bytes): (u32, u32, u32, u32, u32, u32);
    if !is_tcp {
        for i in 0..n_msgs {
            let msg = i + 1;
            push(
                "client", "server", "datagram", Some(msg), None, None, None,
                format!("UDP datagram {} sent: 8-byte header + {} payload bytes. No handshake, no sequence number, no ACK.", msg, PAYLOAD),
            );
            push(
                "server", "app", "deliver", Some(msg), None, None, None,
                format!("Datagram {} handed to the server application independently — UDP may lose, duplicate or reorder datagrams.", msg),
            );
        }
        handshake_events = 0;
        data_events = n_msgs * 2;
        teardown_events = 0;
        payload_bytes = n_msgs * PAYLOAD;
        header_bytes = n_msgs * 8;
        total_bytes = payload_bytes + header_bytes;
    } else {
        // Three-way handshake.
        push(
            "client", "server", "control", None, Some("SYN"), Some(1000), Some(0),
            "SYN: client asks to open a connection and synchronises its initial sequence number 1000.".to_string(),
        );
        push(
            "server",
            "client",
            "control",
            None,
            Some("SYN, ACK"),
            Some(5000),
            Some(1001),
            "SYN+ACK: server acknowledges 1001 and sends its own ISN 5000.".to_string(),
        );
        push(
            "client",
            "server",
            "control",
            None,
            Some("ACK"),
            Some(1001),
            Some(5001),
            "ACK: connection ESTABLISHED. Now data can flow as an ordered, reliable byte stream."
                .to_string(),
        );
        for i in 0..n_msgs {
            let msg = i + 1;
            let seq = 1001 + i * PAYLOAD;
            push(
                "client",
                "server",
                "data",
                Some(msg),
                Some("PSH, ACK"),
                Some(seq),
                Some(5001),
                format!(
                    "Segment {} carries {} payload bytes at seq={} (20-byte TCP header).",
                    msg, PAYLOAD, seq
                ),
            );
            push(
                "server",
                "app",
                "deliver",
                Some(msg),
                None,
                Some(seq),
                None,
                format!(
                    "Segment {} arrives in order and is delivered to the server application.",
                    msg
                ),
            );
            push(
                "server",
                "client",
                "ack",
                Some(msg),
                Some("ACK"),
                Some(5001),
                Some(seq + PAYLOAD),
                format!(
                    "ACK {}: server confirms all {} bytes up to {} were received correctly.",
                    seq + PAYLOAD,
                    seq + PAYLOAD - 1000,
                    seq + PAYLOAD
                ),
            );
        }
        // Four-way close.
        let last_seq = 1001 + n_msgs * PAYLOAD;
        push(
            "client", "server", "control", None, Some("FIN, ACK"), Some(last_seq), Some(5001),
            format!("FIN+ACK (seq={}): client closes its sending direction. FIN consumes one sequence number.", last_seq),
        );
        push(
            "server",
            "client",
            "control",
            None,
            Some("ACK"),
            Some(5001),
            Some(last_seq + 1),
            format!(
                "Server ACKs the FIN (ack={}) and enters CLOSE_WAIT.",
                last_seq + 1
            ),
        );
        push(
            "server",
            "client",
            "control",
            None,
            Some("FIN, ACK"),
            Some(5001),
            Some(last_seq + 1),
            "Server sends its own FIN; both directions are now closed.".to_string(),
        );
        push(
            "client", "server", "control", None, Some("ACK"), Some(last_seq + 1), Some(5002),
            "Client sends the final ACK (ack=5002); the connection closes (client waits 2×MSL in TIME_WAIT).".to_string(),
        );
        handshake_events = 3;
        data_events = n_msgs * 3;
        teardown_events = 4;
        payload_bytes = n_msgs * PAYLOAD;
        // Wire segments: 3 handshake + (1 data + 1 ACK) per message + 4 close, each 20-byte header.
        header_bytes = (handshake_events + n_msgs * 2 + teardown_events) * 20;
        total_bytes = payload_bytes + header_bytes;
    }
    let event_count = events.len() as u32;
    let proto_name = if is_tcp { "TCP" } else { "UDP" };
    let overhead_pct = (total_bytes - payload_bytes) as f64 / total_bytes as f64 * 100.0;
    let efficiency_pct = payload_bytes as f64 / total_bytes as f64 * 100.0;
    let summary = if is_tcp {
        format!(
            "TCP needs {} events for {} message(s): 3 handshake segments, {} data/ACK events and 4 close segments. Every segment carries 20 header bytes, so {} payload bytes travel inside {} wire bytes ({:.1}% overhead). The connection is ordered, reliable and flow/congestion controlled.",
            event_count, n_msgs, data_events, payload_bytes, total_bytes, overhead_pct
        )
    } else {
        format!(
            "UDP needs only {} events for {} message(s): two events per datagram and zero setup/teardown. Each datagram carries an 8-byte header, so {} payload bytes travel inside {} wire bytes ({:.1}% overhead). Delivery is not guaranteed to be ordered, reliable or congestion controlled.",
            event_count, n_msgs, payload_bytes, total_bytes, overhead_pct
        )
    };
    let notes = vec![
        "Event count = handshake + data/ACK events + teardown; for TCP the server-side 'deliver' event is a local application hand-off, not a separate wire segment.".to_string(),
        "Header sizes are the fixed IPv4-era minimums: UDP 8 bytes, TCP 20 bytes (no options). Real IPv4/IPv6 headers add 20/40 bytes per packet on top.".to_string(),
        "Payload is 10 bytes per message here so students can count events and bytes by hand; real applications use far larger payloads, which amortises the TCP handshake and headers.".to_string(),
        "Use TCP when you need every byte in order (web pages, files, email); use UDP when you want low latency and can tolerate loss (DNS queries, live voice/video, games).".to_string(),
    ];
    Ok(format!(
        "{{\"ok\":true,\"proto\":{},\"protocol\":{},\"nMsgs\":{},\"payloadBytesPerMsg\":{},\"events\":[{}],\"metrics\":{{\"eventCount\":{},\"handshakeEvents\":{},\"dataEvents\":{},\"teardownEvents\":{},\"payloadBytes\":{},\"headerBytes\":{},\"totalWireBytes\":{},\"overheadPct\":{},\"efficiencyPct\":{}}},\"properties\":{{\"connectionOriented\":{},\"reliable\":{},\"ordered\":{},\"flowControl\":{},\"congestionControl\":{},\"handshakeEvents\":{},\"headerBytesPerSegment\":{}}},\"summary\":{},\"notes\":{}}}",
        proto, json_str(proto_name), n_msgs, PAYLOAD, events.join(","),
        event_count, handshake_events, data_events, teardown_events,
        payload_bytes, header_bytes, total_bytes, num(overhead_pct), num(efficiency_pct),
        json_bool(is_tcp), json_bool(is_tcp), json_bool(is_tcp), json_bool(is_tcp), json_bool(is_tcp),
        handshake_events, if is_tcp { 20 } else { 8 }, json_str(&summary), json_str_arr(&notes)
    ))
}

#[no_mangle]
pub extern "C" fn cn_socket_sim(proto: u32, n_msgs: u32) -> u32 {
    publish(&match socket_sim_core(proto, n_msgs) {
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

    /// Find a scalar/array value following `"key":` in compact JSON. Uses the
    /// last occurrence because metrics are emitted after event arrays.
    fn last_field(j: &str, key: &str) -> String {
        let pat = format!("\"{}\":", key);
        let start = j.rfind(&pat).unwrap() + pat.len();
        let rest = &j[start..];
        let end = rest.find([',', '}']).unwrap_or(rest.len());
        rest[..end].trim_matches('"').to_string()
    }

    #[test]
    fn handshake_values() {
        let j = tcp_handshake_core();
        assert!(contains(&j, "\"ok\":true"));
        assert!(contains(&j, "\"flags\":\"SYN\""));
        assert!(contains(&j, "\"flags\":\"SYN, ACK\""));
        assert!(contains(&j, "\"flags\":\"ACK\""));
        assert_eq!(j.matches("\"step\":").count(), 3);
        assert!(contains(
            &j,
            "\"nextSeq\":{\"client\":1001,\"server\":5001}"
        ));
        assert!(contains(
            &j,
            "\"nextAck\":{\"client\":5001,\"server\":1001}"
        ));
        assert!(contains(&j, "\"ack\":1001"));
        assert!(contains(&j, "\"seq\":5000,\"ack\":1001"));
        assert!(contains(&j, "\"clientState\":\"ESTABLISHED\""));
        assert!(contains(&j, "\"serverState\":\"ESTABLISHED\""));
        assert!(contains(&j, "\"serverState\":\"LISTEN\""));
        assert!(contains(&j, "\"serverState\":\"SYN_RCVD\""));
    }

    #[test]
    fn close_states_and_sequence_numbers() {
        let j = tcp_close_core();
        assert!(contains(&j, "\"ok\":true"));
        assert_eq!(j.matches("\"step\":").count(), 4);
        for state in [
            "FIN_WAIT_1",
            "FIN_WAIT_2",
            "TIME_WAIT",
            "CLOSE_WAIT",
            "LAST_ACK",
            "CLOSED",
        ] {
            assert!(
                contains(&j, &format!("\"{}\"", state)),
                "missing state {}",
                state
            );
        }
        assert!(contains(&j, "\"seq\":1001,\"ack\":5001"));
        assert!(contains(&j, "\"ack\":1002"));
        assert!(contains(&j, "\"ack\":5002"));
        assert!(contains(
            &j,
            "\"nextSeq\":{\"client\":1002,\"server\":5002}"
        ));
        assert!(contains(&j, "\"flags\":\"FIN, ACK\""));
        assert_eq!(j.matches("\"flags\":\"FIN, ACK\"").count(), 2);
    }

    #[test]
    fn congestion_reno_vs_tahoe() {
        // Loss in round 5 at cwnd 16 (bit 4).
        let reno = tcp_congestion_core(0, 8, 1 << 4, 0).unwrap();
        assert!(contains(&reno, "\"ok\":true"));
        assert!(contains(&reno, "\"algoName\":\"TCP Reno\""));
        assert!(contains(&reno, "{\"round\":5,\"phaseStart\":\"congestion-avoidance\",\"phaseEnd\":\"fast-recovery\",\"cwndStart\":16,\"cwndEnd\":11,\"ssthreshStart\":16,\"ssthreshEnd\":8,\"event\":\"loss\""));
        assert!(contains(&reno, "{\"round\":6,\"phaseStart\":\"fast-recovery\",\"phaseEnd\":\"congestion-avoidance\",\"cwndStart\":11,\"cwndEnd\":8"));
        assert!(contains(&reno, "{\"round\":7,\"phaseStart\":\"congestion-avoidance\",\"phaseEnd\":\"congestion-avoidance\",\"cwndStart\":8,\"cwndEnd\":9"));
        assert!(contains(
            &reno,
            "\"final\":{\"cwnd\":10,\"ssthresh\":8,\"phase\":\"congestion-avoidance\"}"
        ));
        assert!(contains(&reno, "\"cwndSeries\":[2,4,8,16,11,8,9,10]"));
        let tahoe = tcp_congestion_core(1, 8, 1 << 4, 0).unwrap();
        assert!(contains(&tahoe, "\"algoName\":\"TCP Tahoe\""));
        assert!(contains(&tahoe, "{\"round\":5,\"phaseStart\":\"congestion-avoidance\",\"phaseEnd\":\"slow-start\",\"cwndStart\":16,\"cwndEnd\":1,\"ssthreshStart\":16,\"ssthreshEnd\":8,\"event\":\"loss\""));
        assert!(contains(&tahoe, "{\"round\":6,\"phaseStart\":\"slow-start\",\"phaseEnd\":\"slow-start\",\"cwndStart\":1,\"cwndEnd\":2"));
        assert!(contains(&tahoe, "\"cwndSeries\":[2,4,8,16,1,2,4,8]"));
        assert!(contains(
            &tahoe,
            "\"final\":{\"cwnd\":8,\"ssthresh\":8,\"phase\":\"congestion-avoidance\"}"
        ));
    }

    #[test]
    fn congestion_timeout_and_validation() {
        // Timeout in round 4 (bit 3) from cwnd 8.
        let j = tcp_congestion_core(0, 6, 0, 1 << 3).unwrap();
        assert!(contains(&j, "\"cwndSeries\":[2,4,8,1,2,4]"));
        assert!(contains(&j, "{\"round\":4,\"phaseStart\":\"slow-start\",\"phaseEnd\":\"slow-start\",\"cwndStart\":8,\"cwndEnd\":1,\"ssthreshStart\":16,\"ssthreshEnd\":4,\"event\":\"timeout\""));
        assert!(contains(
            &j,
            "\"final\":{\"cwnd\":4,\"ssthresh\":4,\"phase\":\"congestion-avoidance\"}"
        ));
        assert_eq!(last_field(&j, "peakCwnd"), "8");
        // No loss: slow start to 16 then additive increase.
        let j = tcp_congestion_core(1, 6, 0, 0).unwrap();
        assert!(contains(&j, "\"cwndSeries\":[2,4,8,16,17,18]"));
        // A timeout on the same round as a loss is rejected.
        assert!(tcp_congestion_core(0, 8, 1 << 2, 1 << 2).is_err());
        assert!(tcp_congestion_core(2, 8, 0, 0).is_err());
        assert!(tcp_congestion_core(0, 0, 0, 0).is_err());
        assert!(tcp_congestion_core(0, 4, 1 << 4, 0).is_err());
        assert!(tcp_congestion_core(0, 41, 0, 0).is_err());
    }

    #[test]
    fn dns_aliases_nxdomain_and_nodata() {
        let j = dns_resolve_core("www.example.com").unwrap();
        assert!(contains(&j, "\"status\":\"NOERROR\""));
        assert!(contains(&j, "\"nxdomain\":false"));
        assert!(contains(&j, "\"canonical\":\"example.com\""));
        assert!(contains(
            &j,
            "\"cnameChain\":[\"www.example.com\",\"example.com\"]"
        ));
        assert!(contains(&j, "{\"name\":\"www.example.com\",\"type\":\"CNAME\",\"ttl\":300,\"data\":\"example.com\"}"));
        assert!(contains(
            &j,
            "{\"name\":\"example.com\",\"type\":\"A\",\"ttl\":3600,\"data\":\"192.0.2.10\"}"
        ));
        assert_eq!(last_field(&j, "answerCount"), "2");

        // Two-hop CNAME chain.
        let j = dns_resolve_core("blog.example.org A").unwrap();
        assert!(contains(
            &j,
            "\"cnameChain\":[\"blog.example.org\",\"www.example.org\",\"example.org\"]"
        ));
        assert!(contains(
            &j,
            "{\"name\":\"example.org\",\"type\":\"A\",\"ttl\":3600,\"data\":\"192.0.2.20\"}"
        ));

        // A CNAME query returns only the alias record.
        let j = dns_resolve_core("www.ace.edu CNAME").unwrap();
        assert!(contains(&j, "\"answers\":[{\"name\":\"www.ace.edu\",\"type\":\"CNAME\",\"ttl\":300,\"data\":\"ace.edu\"}]"));
        assert_eq!(last_field(&j, "answerCount"), "1");

        // Apex records and trailing-dot + case insensitivity.
        let j = dns_resolve_core("ACE.EDU. aaaa").unwrap();
        assert!(contains(
            &j,
            "\"query\":{\"name\":\"ace.edu\",\"type\":\"AAAA\"}"
        ));
        assert!(contains(&j, "\"data\":\"2001:db8:ace::10\""));

        // Query type at an alias follows the CNAME chain then applies the type.
        let j = dns_resolve_core("www.example.com MX").unwrap();
        assert!(contains(&j, "\"data\":\"10 mail.example.com\""));
        assert!(contains(
            &j,
            "{\"name\":\"www.example.com\",\"type\":\"CNAME\""
        ));

        // NXDOMAIN inside the zone and outside the built-in zone.
        let j = dns_resolve_core("doesnotexist.example.com A").unwrap();
        assert!(contains(&j, "\"status\":\"NXDOMAIN\""));
        assert!(contains(&j, "\"statusCode\":3"));
        assert!(contains(&j, "\"nxdomain\":true"));
        assert!(contains(&j, "\"answers\":[]"));
        let j = dns_resolve_core("google.com").unwrap();
        assert!(contains(&j, "\"status\":\"NXDOMAIN\""));
        assert!(contains(&j, "\"zone\":null"));

        // NODATA: name exists, no record of that type.
        let j = dns_resolve_core("mail.example.com CNAME").unwrap();
        assert!(contains(&j, "\"status\":\"NOERROR\""));
        assert!(contains(&j, "\"nodata\":true"));
        assert!(contains(&j, "\"answers\":[]"));
        let j = dns_resolve_core("ns1.example.com AAAA").unwrap();
        assert!(contains(&j, "\"nodata\":true"));
        // AAAA at an alias is followed to the canonical name.
        let j = dns_resolve_core("www.ace.edu AAAA").unwrap();
        assert!(contains(&j, "\"data\":\"2001:db8:ace::10\""));
        assert!(contains(&j, "\"nodata\":false"));

        // Validation.
        assert!(dns_resolve_core("").is_err());
        assert!(dns_resolve_core("bad..example.com").is_err());
        assert!(dns_resolve_core("-bad.example.com").is_err());
        assert!(dns_resolve_core("example.com SRV").is_err());
        assert!(dns_resolve_core("a b c").is_err());
    }

    #[test]
    fn http_routes_and_status_codes() {
        let ok = http_core("GET / HTTP/1.1\r\nHost: lab.test\r\nUser-Agent: qa\r\n\r\n");
        assert!(contains(&ok, "\"ok\":true"));
        assert!(contains(&ok, "\"status\":200,\"statusText\":\"OK\""));
        assert!(contains(&ok, "\"route\":\"/\""));
        assert!(contains(&ok, "\"raw\":\"HTTP/1.1 200 OK\\r\\nServer: RustRush-CNLab/1.0\\r\\nContent-Type: text/html; charset=utf-8\\r\\n"));
        assert!(contains(&ok, "\"headerCount\":2"));

        let about = http_core("GET /about HTTP/1.1\r\nHost: lab.test\r\n\r\n");
        assert!(contains(&about, "\"route\":\"/about\""));
        assert!(contains(&about, "About — RustRush CN Lab"));

        let status = http_core("GET /api/status HTTP/1.1\r\nHost: lab.test\r\n\r\n");
        assert!(contains(&status, "Content-Type: application/json"));
        assert!(contains(&status, "\\\"status\\\":\\\"ok\\\""));
        assert!(contains(&status, "\"route\":\"/api/status\""));

        // Wrong method on an existing path: 405 + Allow.
        let m = http_core("POST /about HTTP/1.1\r\nHost: lab.test\r\nContent-Length: 0\r\n\r\n");
        assert!(contains(
            &m,
            "\"status\":405,\"statusText\":\"Method Not Allowed\""
        ));
        assert!(contains(&m, "Allow: GET"));
        assert!(contains(&m, "\"route\":\"/about\""));

        let miss = http_core("GET /nope HTTP/1.1\r\nHost: lab.test\r\n\r\n");
        assert!(contains(
            &miss,
            "\"status\":404,\"statusText\":\"Not Found\""
        ));
        assert!(contains(&miss, "\"route\":null"));
        assert!(contains(&miss, "No route matches"));

        // Echo GET query string.
        let echo = http_core("GET /echo?name=srikar&x=1 HTTP/1.1\r\nHost: lab.test\r\n\r\n");
        assert!(contains(&echo, "Echo query: name=srikar&x=1"));
        assert!(contains(&echo, "\"query\":\"name=srikar&x=1\""));

        // Echo POST body with Content-Length framing.
        let echo = http_core("POST /echo HTTP/1.1\r\nHost: lab.test\r\nContent-Type: text/plain\r\nContent-Length: 5\r\n\r\nhelloEXTRA");
        assert!(contains(&echo, "\"body\":\"hello\""));
        assert!(contains(&echo, "\"status\":200"));
        assert!(contains(&echo, "POST /echo"));
        assert!(contains(&echo, "Echoed the request body (5 byte(s))"));

        // 301 redirect.
        let old = http_core("GET /old HTTP/1.1\r\nHost: lab.test\r\n\r\n");
        assert!(contains(
            &old,
            "\"status\":301,\"statusText\":\"Moved Permanently\""
        ));
        assert!(contains(&old, "Location: /"));
        assert!(contains(&old, "\"route\":\"/old\""));

        // Percent-decoded path.
        let enc = http_core("GET /%61bout HTTP/1.1\r\nHost: lab.test\r\n\r\n");
        assert!(contains(&enc, "\"path\":\"/about\""));
        assert!(contains(&enc, "\"status\":200"));
    }

    #[test]
    fn http_malformed_requests_return_400() {
        let cases = [
            ("", "empty request"),
            ("HELLO\r\n\r\n", "Malformed request line"),
            (
                "get / HTTP/1.1\r\nHost: x\r\n\r\n",
                "case-sensitive and uppercase",
            ),
            (
                "GET / HTTP/2.0\r\nHost: x\r\n\r\n",
                "Unsupported HTTP version",
            ),
            (
                "GET nope HTTP/1.1\r\nHost: x\r\n\r\n",
                "Invalid request target",
            ),
            ("GET / HTTP/1.1\r\nHost x\r\n\r\n", "Malformed header"),
            (
                "GET / HTTP/1.1\r\nBad Name: x\r\n\r\n",
                "Invalid header name",
            ),
            (
                "POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: 10\r\n\r\nshort",
                "Incomplete body",
            ),
            (
                "POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: abc\r\n\r\n",
                "Invalid Content-Length",
            ),
            (
                "GET /%zz HTTP/1.1\r\nHost: x\r\n\r\n",
                "invalid percent-encoding",
            ),
        ];
        for (raw, needle) in cases {
            let j = http_core(raw);
            assert!(contains(&j, "\"ok\":true"), "{}", raw);
            assert!(
                contains(&j, "\"status\":400,\"statusText\":\"Bad Request\""),
                "{:?} -> {}",
                raw,
                j
            );
            assert!(contains(&j, "\"request\":null"), "{:?} -> {}", raw, j);
            let e = last_field(&j, "parseError");
            assert!(
                e.contains(needle),
                "{:?}: expected '{}' in parseError '{}'",
                raw,
                needle,
                e
            );
        }
        // HTTP/1.0 is accepted.
        let j = http_core("GET / HTTP/1.0\r\n\r\n");
        assert!(contains(&j, "\"status\":200"));
        assert!(contains(&j, "\"version\":\"HTTP/1.0\""));
    }

    #[test]
    fn socket_timeline_metrics() {
        let udp = socket_sim_core(0, 8).unwrap();
        assert!(contains(&udp, "\"protocol\":\"UDP\""));
        assert_eq!(last_field(&udp, "eventCount"), "16");
        assert_eq!(last_field(&udp, "totalWireBytes"), "144");
        assert_eq!(last_field(&udp, "headerBytes"), "64");
        assert_eq!(last_field(&udp, "payloadBytes"), "80");
        assert_eq!(last_field(&udp, "overheadPct"), "44.444444");
        assert!(contains(&udp, "\"connectionOriented\":false"));
        assert!(contains(&udp, "\"reliable\":false"));
        assert!(contains(&udp, "\"handshakeEvents\":0"));
        assert_eq!(udp.matches("\"kind\":\"datagram\"").count(), 8);

        let tcp = socket_sim_core(1, 8).unwrap();
        assert!(contains(&tcp, "\"protocol\":\"TCP\""));
        assert_eq!(last_field(&tcp, "eventCount"), "31");
        assert!(31 < 40, "timeline must stay under 40 events for n_msgs<=8");
        assert_eq!(last_field(&tcp, "handshakeEvents"), "3");
        assert_eq!(last_field(&tcp, "teardownEvents"), "4");
        assert_eq!(last_field(&tcp, "dataEvents"), "24");
        assert_eq!(last_field(&tcp, "payloadBytes"), "80");
        assert_eq!(last_field(&tcp, "headerBytes"), "460");
        assert_eq!(last_field(&tcp, "totalWireBytes"), "540");
        assert!(contains(&tcp, "\"connectionOriented\":true"));
        assert!(contains(&tcp, "\"reliable\":true"));
        assert_eq!(tcp.matches("\"kind\":\"control\"").count(), 7);
        assert_eq!(tcp.matches("\"kind\":\"data\"").count(), 8);
        assert_eq!(tcp.matches("\"kind\":\"ack\"").count(), 8);
        assert_eq!(tcp.matches("\"kind\":\"deliver\"").count(), 8);
        // Handshake ack/seq values.
        assert!(contains(
            &tcp,
            "\"flags\":\"SYN, ACK\",\"seq\":5000,\"ack\":1001"
        ));
        assert!(contains(&tcp, "{\"t\":3,\"from\":\"client\",\"to\":\"server\",\"kind\":\"data\",\"msg\":1,\"flags\":\"PSH, ACK\",\"seq\":1001,\"ack\":5001"));
        // One-message minimum.
        let small = socket_sim_core(1, 1).unwrap();
        assert_eq!(last_field(&small, "eventCount"), "10");
        assert!(socket_sim_core(2, 1).is_err());
        assert!(socket_sim_core(0, 0).is_err());
        assert!(socket_sim_core(0, 9).is_err());
    }
}
