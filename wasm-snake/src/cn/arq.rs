//! CN module 6: Flow & error control — a deterministic, tick-based discrete
//! event simulator for Stop-and-Wait, Go-Back-N and Selective Repeat ARQ.
//!
//! Model (educational, integer ticks):
//!   * DATA and ACK serialization each take 1 tick; propagation adds `prop_ticks`.
//!   * The sender may have `window` unacknowledged frames in flight;
//!     Stop-and-Wait forces window = 1.
//!   * SW: receiver accepts the next expected frame, ACKs it, duplicates are
//!     re-ACKed but never delivered twice.
//!   * GBN: receiver only accepts in-order frames, discards out-of-order frames
//!     and sends cumulative ACKs. Sender has one timer on `base`; timeout
//!     retransmits every frame base..next_seq-1.
//!   * SR: receiver buffers in-window frames and ACKs each individually.
//!     Sender times out and retransmits only the expired frame.
//!   * Drop tokens: `f:<frame>:<n>` drops the n-th transmission of a DATA frame;
//!     `a:<ack>:<n>` drops the n-th ACK with that number sent by the receiver.
//!     n defaults to 1. Empty drop spec = no loss.

use super::{json_bool, json_str, json_str_arr, num, publish, read_text};
use std::collections::{BTreeSet, HashMap, HashSet};

fn err(msg: impl Into<String>) -> String {
    format!("{{\"ok\":false,\"error\":{}}}", json_str(&msg.into()))
}

#[derive(Default)]
struct DropSpec {
    frames: HashSet<(u32, u32)>,
    acks: HashSet<(u32, u32)>,
}

fn parse_triplet(tok: &str, n_frames: u32, kind: &str) -> Result<(u32, u32), String> {
    let parts: Vec<&str> = tok.split(':').collect();
    if parts.len() < 2 || parts.len() > 3 {
        return Err(format!(
            "bad drop token '{}' (expected {}:<1..{}>:<occurrence>)",
            tok,
            if kind == "f" { "f" } else { "a" },
            n_frames
        ));
    }
    let id: u32 = parts[1]
        .parse()
        .map_err(|_| format!("bad number in drop token '{}'", tok))?;
    if id == 0 || id > n_frames {
        return Err(format!(
            "drop token '{}': frame/ACK number must be 1..={}",
            tok, n_frames
        ));
    }
    let nth: u32 = if parts.len() == 3 {
        parts[2]
            .parse()
            .map_err(|_| format!("bad occurrence number in drop token '{}'", tok))?
    } else {
        1
    };
    if nth == 0 {
        return Err(format!("drop token '{}': occurrence must be >= 1", tok));
    }
    Ok((id, nth))
}

fn parse_drop_spec(text: &str, n_frames: u32) -> Result<DropSpec, String> {
    let mut spec = DropSpec::default();
    for raw in text.split(|c: char| c == ',' || c.is_whitespace()) {
        let tok = raw.trim();
        if tok.is_empty() {
            continue;
        }
        if let Some(rest) = tok.strip_prefix("f:") {
            let (id, nth) = parse_triplet(&format!("f:{}", rest), n_frames, "f")?;
            spec.frames.insert((id, nth));
        } else if let Some(rest) = tok.strip_prefix("a:") {
            let (id, nth) = parse_triplet(&format!("a:{}", rest), n_frames, "a")?;
            spec.acks.insert((id, nth));
        } else {
            return Err(format!(
                "unknown drop token '{}' — use f:<frame>:<n> or a:<ack>:<n>",
                tok
            ));
        }
    }
    Ok(spec)
}

#[derive(Clone)]
struct FrameStat {
    frame: u32,
    transmissions: u32,
    delivered: bool,
    first_send: Option<u32>,
    delivered_at: Option<u32>,
    acked: bool,
}

struct Event {
    t: u32,
    side: &'static str,
    kind: &'static str,
    frame: Option<u32>,
    ack: Option<u32>,
    detail: String,
}

struct DataArr {
    t: u32,
    frame: u32,
    dropped: bool,
}

struct AckArr {
    t: u32,
    ack: u32,
    dropped: bool,
}

struct Sim {
    protocol: u32,
    n: u32,
    window: u32,
    timeout: u32,
    prop: u32,
    drops: DropSpec,
    events: Vec<Event>,
    frames: Vec<FrameStat>,
    t: u32,
    base: u32,
    next_seq: u32,
    rcv_expected: u32,
    rcv_base: u32,
    buffered: BTreeSet<u32>,
    delivered: u32,
    timer: Option<u32>,
    timers: Vec<Option<u32>>,
    retransmit_queue: Vec<u32>,
    data_arrivals: Vec<DataArr>,
    ack_arrivals: Vec<AckArr>,
    ack_occ: HashMap<u32, u32>,
    dropped_frames: u32,
    dropped_acks: u32,
    timeouts: u32,
    total_ticks: u32,
}

impl Sim {
    fn new(protocol: u32, n: u32, window: u32, timeout: u32, prop: u32, drops: DropSpec) -> Self {
        Sim {
            protocol,
            n,
            window: if protocol == 0 { 1 } else { window },
            timeout,
            prop,
            drops,
            events: Vec::new(),
            frames: (1..=n)
                .map(|f| FrameStat {
                    frame: f,
                    transmissions: 0,
                    delivered: false,
                    first_send: None,
                    delivered_at: None,
                    acked: false,
                })
                .collect(),
            t: 0,
            base: 1,
            next_seq: 1,
            rcv_expected: 1,
            rcv_base: 1,
            buffered: BTreeSet::new(),
            delivered: 0,
            timer: None,
            timers: vec![None; n as usize + 1],
            retransmit_queue: Vec::new(),
            data_arrivals: Vec::new(),
            ack_arrivals: Vec::new(),
            ack_occ: HashMap::new(),
            dropped_frames: 0,
            dropped_acks: 0,
            timeouts: 0,
            total_ticks: 0,
        }
    }

    fn ev(
        &mut self,
        side: &'static str,
        kind: &'static str,
        frame: Option<u32>,
        ack: Option<u32>,
        detail: String,
    ) {
        let t = self.t;
        self.events.push(Event {
            t,
            side,
            kind,
            frame,
            ack,
            detail,
        });
    }

    fn send_ack(&mut self, ack: u32) {
        if ack == 0 {
            return;
        }
        let occ = self.ack_occ.entry(ack).or_insert(0);
        *occ += 1;
        let dropped = self.drops.acks.contains(&(ack, *occ));
        self.ev(
            "receiver",
            "ack",
            None,
            Some(ack),
            format!("Receiver sends ACK {}", ack),
        );
        let t = self.t + 1 + self.prop;
        self.ack_arrivals.push(AckArr { t, ack, dropped });
    }

    fn deliver_frame(&mut self, f: u32) {
        if f < 1 || f > self.n {
            return;
        }
        let idx = (f - 1) as usize;
        if !self.frames[idx].delivered {
            self.frames[idx].delivered = true;
            self.frames[idx].delivered_at = Some(self.t);
            self.delivered += 1;
            self.ev(
                "receiver",
                "deliver",
                Some(f),
                None,
                format!("Deliver frame {} to the network layer (in order)", f),
            );
        }
    }

    fn handle_data(&mut self, arr: DataArr) {
        let f = arr.frame;
        if arr.dropped {
            self.dropped_frames += 1;
            self.ev(
                "channel",
                "drop",
                Some(f),
                None,
                format!("Data frame {} is lost in transit", f),
            );
            return;
        }
        self.ev(
            "receiver",
            "recv",
            Some(f),
            None,
            format!("Receiver receives frame {}", f),
        );
        match self.protocol {
            0 | 1 => {
                if f == self.rcv_expected {
                    self.deliver_frame(f);
                    self.rcv_expected += 1;
                    // SW ACKs each frame; GBN sends a cumulative ACK.
                    self.send_ack(self.rcv_expected - 1);
                } else if f < self.rcv_expected {
                    self.ev(
                        "receiver",
                        "discard",
                        Some(f),
                        None,
                        format!(
                            "Duplicate frame {} — do not deliver it again; re-ACK {}",
                            f,
                            self.rcv_expected - 1
                        ),
                    );
                    self.send_ack(self.rcv_expected - 1);
                } else {
                    // SW should not see future frames; GBN discards out-of-order frames.
                    self.ev(
                        "receiver",
                        "discard",
                        Some(f),
                        None,
                        format!(
                            "Out-of-order frame {} discarded (expected {})",
                            f, self.rcv_expected
                        ),
                    );
                    if self.protocol == 1 && self.rcv_expected > 1 {
                        self.send_ack(self.rcv_expected - 1);
                    }
                }
            }
            _ => {
                // Selective Repeat: accept any frame inside the receive window.
                if f >= self.rcv_base && f < self.rcv_base + self.window {
                    self.send_ack(f);
                    if f >= self.rcv_base {
                        self.buffered.insert(f);
                    }
                    while self.buffered.contains(&self.rcv_base) {
                        let d = self.rcv_base;
                        self.buffered.remove(&d);
                        self.deliver_frame(d);
                        self.rcv_base += 1;
                    }
                } else if f < self.rcv_base {
                    self.ev(
                        "receiver",
                        "discard",
                        Some(f),
                        None,
                        format!("Duplicate frame {} — already delivered; re-ACK {}", f, f),
                    );
                    self.send_ack(f);
                } else {
                    self.ev(
                        "receiver",
                        "discard",
                        Some(f),
                        None,
                        format!("Frame {} is outside the receive window", f),
                    );
                }
            }
        }
    }

    fn handle_ack(&mut self, arr: AckArr) {
        let a = arr.ack;
        if arr.dropped {
            self.dropped_acks += 1;
            self.ev(
                "channel",
                "ack-drop",
                None,
                Some(a),
                format!("ACK {} is lost in transit", a),
            );
            return;
        }
        self.ev(
            "sender",
            "ack-recv",
            None,
            Some(a),
            format!("Sender receives ACK {}", a),
        );
        if self.protocol == 0 {
            if a == self.base && self.base <= self.n {
                self.frames[(self.base - 1) as usize].acked = true;
                self.base += 1;
                self.next_seq = self.next_seq.max(self.base);
                self.timer = None;
                let b = self.base;
                self.ev(
                    "sender",
                    "window",
                    None,
                    Some(a),
                    format!("Window advanced: base is now {}", b),
                );
            }
        } else if self.protocol == 1 {
            if a >= self.base && a <= self.n {
                let b0 = self.base;
                for f in b0..=a {
                    self.frames[(f - 1) as usize].acked = true;
                }
                self.base = a + 1;
                self.next_seq = self.next_seq.max(self.base);
                if self.base <= self.n && self.base < self.next_seq {
                    // Restart the single timer for the new oldest unacknowledged frame.
                    self.timer = Some(self.t + self.timeout);
                } else {
                    self.timer = None;
                }
                let b = self.base;
                self.ev(
                    "sender",
                    "window",
                    None,
                    Some(a),
                    format!("Window advanced: base is now {}", b),
                );
            }
        } else if a >= self.base && a < self.next_seq && a <= self.n {
            let idx = (a - 1) as usize;
            if !self.frames[idx].acked {
                self.frames[idx].acked = true;
                self.timers[a as usize] = None;
                let old = self.base;
                while self.base <= self.n && self.frames[(self.base - 1) as usize].acked {
                    self.base += 1;
                }
                if self.base != old {
                    let b = self.base;
                    self.ev(
                        "sender",
                        "window",
                        None,
                        Some(a),
                        format!("Window advanced: base is now {}", b),
                    );
                }
            }
        }
    }

    fn handle_timeouts(&mut self) {
        if !self.retransmit_queue.is_empty() {
            return;
        }
        if self.protocol == 0 || self.protocol == 1 {
            if let Some(due) = self.timer {
                if due <= self.t && self.base <= self.n && self.base < self.next_seq {
                    self.ev(
                        "sender",
                        "timeout",
                        Some(self.base),
                        None,
                        format!(
                            "Timer expired for frame {} — retransmitting from base",
                            self.base
                        ),
                    );
                    self.timeouts += 1;
                    if self.protocol == 0 {
                        self.retransmit_queue.push(self.base);
                    } else {
                        self.retransmit_queue = (self.base..self.next_seq).collect();
                    }
                    self.timer = None;
                }
            }
        } else {
            // SR: retransmit only the expired frame (oldest expired first).
            let mut expired: Option<u32> = None;
            for f in self.base..self.next_seq {
                if f > self.n || self.frames[(f - 1) as usize].acked {
                    continue;
                }
                if let Some(due) = self.timers[f as usize] {
                    if due <= self.t {
                        expired = Some(f);
                        break;
                    }
                }
            }
            if let Some(f) = expired {
                self.ev(
                    "sender",
                    "timeout",
                    Some(f),
                    None,
                    format!(
                        "Timer expired for frame {} — retransmitting only frame {}",
                        f, f
                    ),
                );
                self.timeouts += 1;
                self.retransmit_queue.push(f);
                self.timers[f as usize] = None;
            }
        }
    }

    fn pump(&mut self) {
        // Pick a retransmission first, skipping frames already acknowledged.
        let mut candidate: Option<(u32, bool)> = None;
        while !self.retransmit_queue.is_empty() {
            let f = self.retransmit_queue.remove(0);
            if f < self.base
                || f > self.n
                || f > self.next_seq
                || self.frames[(f - 1) as usize].acked
            {
                continue;
            }
            if self.protocol == 2 && self.frames[(f - 1) as usize].acked {
                continue;
            }
            candidate = Some((f, true));
            break;
        }
        if candidate.is_none() {
            let allowed = if self.protocol == 0 {
                self.next_seq <= self.n && self.next_seq == self.base
            } else {
                self.next_seq <= self.n && self.next_seq < self.base + self.window
            };
            if allowed {
                let f = self.next_seq;
                self.next_seq += 1;
                candidate = Some((f, false));
            }
        }
        let (f, is_retrans) = match candidate {
            Some(v) => v,
            None => return,
        };
        let idx = (f - 1) as usize;
        self.frames[idx].transmissions += 1;
        let tx = self.frames[idx].transmissions;
        if self.frames[idx].first_send.is_none() {
            self.frames[idx].first_send = Some(self.t);
        }
        let dropped = self.drops.frames.contains(&(f, tx));
        if is_retrans {
            self.ev(
                "sender",
                "retransmit",
                Some(f),
                None,
                format!(
                    "Sender retransmits frame {} (transmission #{}{})",
                    f,
                    tx,
                    if dropped { ", will be lost" } else { "" }
                ),
            );
        } else {
            self.ev(
                "sender",
                "send",
                Some(f),
                None,
                format!(
                    "Sender transmits frame {} (transmission #{}{})",
                    f,
                    tx,
                    if dropped { ", will be lost" } else { "" }
                ),
            );
        }
        if self.protocol == 0 || self.protocol == 1 {
            if f == self.base {
                self.timer = Some(self.t + self.timeout);
            }
        } else {
            self.timers[f as usize] = Some(self.t + self.timeout);
        }
        let t = self.t + 1 + self.prop;
        self.data_arrivals.push(DataArr {
            t,
            frame: f,
            dropped,
        });
    }

    fn run(&mut self) -> Result<(), String> {
        let mut done = false;
        for t in 0..=20_000u32 {
            self.t = t;
            // 1. Channel arrivals (data first, then ACKs) at this tick.
            let mut due_data: Vec<DataArr> = Vec::new();
            self.data_arrivals.retain(|a| {
                if a.t == t {
                    due_data.push(DataArr {
                        t: a.t,
                        frame: a.frame,
                        dropped: a.dropped,
                    });
                    false
                } else {
                    true
                }
            });
            due_data.sort_by_key(|a| a.frame);
            for a in due_data {
                self.handle_data(a);
            }
            let mut due_ack: Vec<AckArr> = Vec::new();
            self.ack_arrivals.retain(|a| {
                if a.t == t {
                    due_ack.push(AckArr {
                        t: a.t,
                        ack: a.ack,
                        dropped: a.dropped,
                    });
                    false
                } else {
                    true
                }
            });
            due_ack.sort_by_key(|a| a.ack);
            for a in due_ack {
                self.handle_ack(a);
            }
            // 2. Timers (after arrivals so an on-time ACK cancels the timer).
            self.handle_timeouts();
            // 3. Sender may transmit at most one frame per tick.
            self.pump();
            // 4. Completion: every frame delivered in order AND sender base past n.
            if self.delivered == self.n && self.base > self.n {
                self.ev(
                    "network",
                    "done",
                    None,
                    None,
                    format!(
                        "All {} frames delivered in order — transfer complete",
                        self.n
                    ),
                );
                self.total_ticks = t.max(1);
                done = true;
                break;
            }
        }
        if done {
            Ok(())
        } else {
            Err("Simulation did not finish — check timeout/drop pattern".into())
        }
    }

    fn json(&self, drop_spec: &str, window_requested: u32) -> String {
        let protocol_name = match self.protocol {
            0 => "Stop-and-Wait",
            1 => "Go-Back-N ARQ",
            _ => "Selective Repeat ARQ",
        };
        let mut ev_json = Vec::with_capacity(self.events.len());
        for e in &self.events {
            let f = e
                .frame
                .map(|x| x.to_string())
                .unwrap_or_else(|| "null".to_string());
            let a = e
                .ack
                .map(|x| x.to_string())
                .unwrap_or_else(|| "null".to_string());
            ev_json.push(format!(
                "{{\"t\":{},\"side\":{},\"kind\":{},\"frame\":{},\"ack\":{},\"detail\":{}}}",
                e.t,
                json_str(e.side),
                json_str(e.kind),
                f,
                a,
                json_str(&e.detail)
            ));
        }
        let mut frames_json = Vec::new();
        for f in &self.frames {
            let first = f
                .first_send
                .map(|x| x.to_string())
                .unwrap_or_else(|| "null".to_string());
            let dat = f
                .delivered_at
                .map(|x| x.to_string())
                .unwrap_or_else(|| "null".to_string());
            frames_json.push(format!(
                "{{\"frame\":{},\"transmissions\":{},\"delivered\":{},\"firstSend\":{},\"deliveredAt\":{},\"acked\":{}}}",
                f.frame, f.transmissions, json_bool(f.delivered), first, dat, json_bool(f.acked)
            ));
        }
        let transmissions: u32 = self.frames.iter().map(|f| f.transmissions).sum();
        let retransmissions = self
            .frames
            .iter()
            .map(|f| f.transmissions.saturating_sub(1))
            .sum::<u32>();
        let total = self.total_ticks.max(1) as f64;
        let eff = (self.n as f64 / total).min(1.0);
        let goodput = self.delivered as f64 / total * 100.0;
        let overhead = if transmissions == 0 {
            0.0
        } else {
            retransmissions as f64 / transmissions as f64 * 100.0
        };
        let model = "Integer-tick discrete-event model: 1 tick to serialise DATA, 1 tick to serialise an ACK, prop_ticks propagation each way. At each tick channel arrivals are processed first, then timers, then the sender may transmit one frame. Stop-and-Wait uses window 1; GBN discards out-of-order frames and retransmits all unacknowledged frames on timeout; SR buffers out-of-order frames and retransmits only the expired frame. Efficiency = n_frames / totalTicks.";
        let notes = vec![
            "A dropped item still occupies its channel for one serialization tick; the drop is reported at its arrival time.".to_string(),
            "Duplicate frames are never delivered twice: SW/GBN re-ACK the last in-order frame, SR re-ACKs the duplicate.".to_string(),
            "Change the loss pattern to compare how GBN and SR recover from the same dropped DATA frame.".to_string(),
        ];
        format!(
            "{{\"ok\":true,\"protocol\":{},\"protocolName\":{},\"nFrames\":{},\"window\":{},\"windowRequested\":{},\"timeout\":{},\"propTicks\":{},\"dropSpec\":{},\"events\":[{}],\"frames\":[{}],\"metrics\":{{\"totalTicks\":{},\"transmissions\":{},\"retransmissions\":{},\"droppedFrames\":{},\"droppedAcks\":{},\"timeouts\":{},\"delivered\":{},\"efficiency\":{},\"goodputFramesPer100Ticks\":{},\"overheadPct\":{}}},\"model\":{},\"notes\":{}}}",
            self.protocol, json_str(protocol_name), self.n, self.window, window_requested, self.timeout, self.prop,
            json_str(drop_spec), ev_json.join(","), frames_json.join(","),
            self.total_ticks, transmissions, retransmissions, self.dropped_frames, self.dropped_acks,
            self.timeouts, self.delivered, num(eff), num(goodput), num(overhead),
            json_str(model), json_str_arr(&notes)
        )
    }
}

fn arq_core(
    protocol: u32,
    n_frames: u32,
    window: u32,
    timeout: u32,
    prop_ticks: u32,
    drop_text: &str,
) -> Result<String, String> {
    if protocol > 2 {
        return Err(
            "protocol must be 0 (Stop-and-Wait), 1 (Go-Back-N) or 2 (Selective Repeat)".into(),
        );
    }
    if n_frames == 0 || n_frames > 32 {
        return Err("n_frames must be between 1 and 32".into());
    }
    if window == 0 || window > 16 {
        return Err("window must be between 1 and 16".into());
    }
    if timeout == 0 || timeout > 200 {
        return Err("timeout must be between 1 and 200 ticks".into());
    }
    if prop_ticks > 20 {
        return Err("prop_ticks must be between 0 and 20".into());
    }
    let drops = parse_drop_spec(drop_text, n_frames)?;
    let mut sim = Sim::new(protocol, n_frames, window, timeout, prop_ticks, drops);
    sim.run()?;
    Ok(sim.json(drop_text.trim(), window))
}

#[no_mangle]
pub extern "C" fn cn_arq_sim(
    protocol: u32,
    n_frames: u32,
    window: u32,
    timeout: u32,
    prop_ticks: u32,
    text_len: u32,
) -> u32 {
    let text = read_text(text_len as usize);
    publish(
        &match arq_core(protocol, n_frames, window, timeout, prop_ticks, &text) {
            Ok(j) => j,
            Err(e) => err(e),
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(j: &str) -> serde_like::J {
        serde_like::parse(j)
    }

    // A tiny JSON value reader is overkill: tests search for scalar fields.
    fn field(j: &str, key: &str) -> String {
        let pat = format!("\"{}\":", key);
        // Metrics are emitted after the per-frame array (which also has a
        // boolean "delivered" field), so search from the end.
        let start = j.rfind(&pat).unwrap() + pat.len();
        let rest = &j[start..];
        let end = rest.find([',', '}']).unwrap();
        rest[..end].trim_matches('"').to_string()
    }

    #[test]
    fn no_loss_all_protocols_deliver_and_arq_beats_sw() {
        let mut ticks = Vec::new();
        for p in 0..=2u32 {
            let j = arq_core(p, 6, 3, 6, 1, "").unwrap();
            assert_eq!(field(&j, "delivered"), "6", "protocol {}: {}", p, j);
            assert_eq!(field(&j, "retransmissions"), "0", "protocol {}: {}", p, j);
            assert_eq!(field(&j, "timeouts"), "0");
            let t: u32 = field(&j, "totalTicks").parse().unwrap();
            ticks.push(t);
            assert!(j.contains("\"ok\":true"));
            // Count deliver events exactly n times.
            assert_eq!(j.matches("\"kind\":\"deliver\"").count(), 6);
        }
        assert!(ticks[1] < ticks[0], "GBN {} < SW {}", ticks[1], ticks[0]);
        assert!(ticks[2] < ticks[0], "SR {} < SW {}", ticks[2], ticks[0]);
    }

    #[test]
    fn gbn_retransmits_window_after_drop() {
        let j = arq_core(1, 6, 3, 5, 1, "f:2:1").unwrap();
        assert_eq!(field(&j, "delivered"), "6", "{}", j);
        assert_eq!(field(&j, "timeouts"), "1", "{}", j);
        let retx: u32 = field(&j, "retransmissions").parse().unwrap();
        assert!(
            retx >= 2,
            "GBN retransmits subsequent unacked frames, got {}",
            retx
        );
        assert!(j.contains("\"kind\":\"retransmit\""));
        assert_eq!(j.matches("\"kind\":\"deliver\"").count(), 6);
    }

    #[test]
    fn sr_retransmits_only_dropped_frame() {
        let j = arq_core(2, 6, 3, 5, 1, "f:2:1").unwrap();
        assert_eq!(field(&j, "delivered"), "6", "{}", j);
        assert_eq!(field(&j, "retransmissions"), "1", "{}", j);
        assert_eq!(field(&j, "timeouts"), "1", "{}", j);
        assert!(j.contains("{\"frame\":2,\"transmissions\":2,\"delivered\":true"));
        assert!(j.contains("{\"frame\":3,\"transmissions\":1,\"delivered\":true"));
    }

    #[test]
    fn ack_loss_is_recovered_without_duplicate_delivery() {
        let j = arq_core(0, 4, 1, 6, 1, "a:2:1").unwrap();
        assert_eq!(field(&j, "delivered"), "4", "{}", j);
        let retx: u32 = field(&j, "retransmissions").parse().unwrap();
        assert!(retx >= 1, "retransmit after ACK loss: {}", j);
        assert_eq!(
            j.matches("\"kind\":\"deliver\"").count(),
            4,
            "no duplicate delivery: {}",
            j
        );
        assert_eq!(j.matches("\"kind\":\"ack-drop\"").count(), 1);
        assert!(j.contains("\"kind\":\"timeout\""));
    }

    #[test]
    fn gbn_ack_loss_and_sr_ack_loss() {
        for p in 1..=2u32 {
            let j = arq_core(p, 5, 2, 4, 1, "a:1:1").unwrap();
            assert_eq!(field(&j, "delivered"), "5", "protocol {}: {}", p, j);
            assert_eq!(j.matches("\"kind\":\"deliver\"").count(), 5);
        }
    }

    #[test]
    fn validation_and_drop_tokens() {
        assert!(arq_core(3, 4, 2, 5, 1, "").is_err());
        assert!(arq_core(0, 0, 1, 5, 1, "").is_err());
        assert!(arq_core(0, 4, 0, 5, 1, "").is_err());
        assert!(arq_core(0, 4, 1, 0, 1, "").is_err());
        assert!(arq_core(0, 4, 1, 5, 1, "x:1").is_err());
        assert!(arq_core(0, 4, 1, 5, 1, "f:9:1").is_err());
        assert!(arq_core(0, 4, 1, 5, 1, "f:2:0").is_err());
        // default occurrence = 1
        let a = arq_core(1, 4, 2, 5, 1, "f:2").unwrap();
        let b = arq_core(1, 4, 2, 5, 1, "f:2:1").unwrap();
        assert_eq!(field(&a, "totalTicks"), field(&b, "totalTicks"));
    }
}

// Test-only tiny helper namespace so the normal JSON parsing is covered by Node tests.
#[cfg(test)]
mod serde_like {
    pub struct J;
    pub fn parse(_: &str) -> J {
        J
    }
}
