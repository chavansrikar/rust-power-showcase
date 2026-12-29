//! Computer Networks Lab — Network Layer engines (IPv4, subnetting, routing,
//! longest-prefix-match forwarding, NAT/NAPT).
//!
//! Pure core functions return JSON strings; the `extern "C"` exports read the
//! shared CN buffers, call the core, and publish the JSON. No panics cross FFI.

use super::{
    json_bool, json_i32_arr, json_str, json_str_arr, json_u32_arr, num, publish, read_in, read_text,
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const INF: f64 = 1e100;
const EPS: f64 = 1e-9;

fn err(msg: impl Into<String>) -> String {
    format!("{{\"ok\":false,\"error\":{}}}", json_str(&msg.into()))
}

fn mask_of(prefix: u32) -> u32 {
    if prefix == 0 {
        0
    } else if prefix >= 32 {
        u32::MAX
    } else {
        u32::MAX << (32 - prefix)
    }
}

fn ip_str(ip: u32) -> String {
    format!(
        "{}.{}.{}.{}",
        (ip >> 24) & 0xff,
        (ip >> 16) & 0xff,
        (ip >> 8) & 0xff,
        ip & 0xff
    )
}

fn ip_octets(ip: u32) -> [u32; 4] {
    [
        (ip >> 24) & 0xff,
        (ip >> 16) & 0xff,
        (ip >> 8) & 0xff,
        ip & 0xff,
    ]
}

fn ip_binary(ip: u32) -> String {
    let o = ip_octets(ip);
    format!("{:08b}.{:08b}.{:08b}.{:08b}", o[0], o[1], o[2], o[3])
}

fn ip_class(ip: u32) -> &'static str {
    match ip >> 24 {
        0..=127 => "A",
        128..=191 => "B",
        192..=223 => "C",
        224..=239 => "D",
        _ => "E",
    }
}

fn is_private(ip: u32) -> bool {
    (ip & 0xff00_0000) == 0x0a00_0000
        || (ip & 0xfff0_0000) == 0xac10_0000
        || (ip & 0xffff_0000) == 0xc0a8_0000
}

fn is_loopback(ip: u32) -> bool {
    (ip >> 24) == 127
}

fn is_link_local(ip: u32) -> bool {
    (ip & 0xffff_0000) == 0xa9fe_0000
}

fn is_multicast(ip: u32) -> bool {
    (ip >> 28) == 0xe
}

fn is_broadcast(ip: u32) -> bool {
    ip == 0xffff_ffff
}

fn is_documentation(ip: u32) -> bool {
    (ip & 0xffff_ff00) == 0xc000_0200
        || (ip & 0xffff_ff00) == 0xc633_6400
        || (ip & 0xffff_ff00) == 0xcb00_7100
}

fn addr_note(ip: u32) -> String {
    if is_broadcast(ip) {
        "Limited broadcast address (255.255.255.255) — delivered to every host on the local network.".to_string()
    } else if is_loopback(ip) {
        "Loopback address (127.0.0.0/8) — refers to this host itself; traffic never leaves the machine.".to_string()
    } else if is_multicast(ip) {
        "Multicast address (224.0.0.0/4) — one-to-many delivery to a group of receivers."
            .to_string()
    } else if is_private(ip) {
        "Private address (RFC 1918) — used inside local networks and not routable on the public Internet.".to_string()
    } else if is_link_local(ip) {
        "Link-local address (169.254.0.0/16) — valid only on the local link (APIPA); not routed."
            .to_string()
    } else if is_documentation(ip) {
        "Documentation address (RFC 5737) — reserved for examples and never assigned to real hosts."
            .to_string()
    } else if ip == 0 {
        "Unspecified address 0.0.0.0 — used as a source before a host has an address, or as a default-route placeholder.".to_string()
    } else {
        format!(
            "Public unicast address (Class {}) — globally routable on the Internet.",
            ip_class(ip)
        )
    }
}

// ---------------------------------------------------------------------------
// 1. IPv4 parsing / analysis
// ---------------------------------------------------------------------------

fn parse_ipv4(input: &str) -> Result<u32, String> {
    let s = input.trim();
    if s.is_empty() {
        return Err("invalid IPv4 address: empty input".to_string());
    }
    let parts: Vec<&str> = s.split('.').collect();
    if parts.len() != 4 {
        return Err(format!(
            "invalid IPv4 address \"{}\": expected 4 octets separated by dots",
            s
        ));
    }
    let mut ip: u32 = 0;
    for (i, part) in parts.iter().enumerate() {
        if part.is_empty() {
            return Err(format!(
                "invalid IPv4 address \"{}\": octet {} is empty",
                s,
                i + 1
            ));
        }
        if !part.bytes().all(|b| b.is_ascii_digit()) {
            return Err(format!(
                "invalid IPv4 address \"{}\": octet {} (\"{}\") contains non-digit characters",
                s,
                i + 1,
                part
            ));
        }
        let val: u32 = part.parse().map_err(|_| {
            format!(
                "invalid IPv4 address \"{}\": octet {} (\"{}\") is out of range 0..255",
                s,
                i + 1,
                part
            )
        })?;
        if val > 255 {
            return Err(format!(
                "invalid IPv4 address \"{}\": octet {} ({}) is out of range 0..255",
                s,
                i + 1,
                val
            ));
        }
        ip = (ip << 8) | val;
    }
    Ok(ip)
}

fn ipv4_json(text: &str) -> String {
    let ip = match parse_ipv4(text) {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    let o = ip_octets(ip);
    let bin_octets = vec![
        format!("{:08b}", o[0]),
        format!("{:08b}", o[1]),
        format!("{:08b}", o[2]),
        format!("{:08b}", o[3]),
    ];
    let note = addr_note(ip);
    format!(
        "{{\"ok\":true,\"ip\":{},\"octets\":[{},{},{},{}],\"binary\":{},\"binaryOctets\":{},\"hex\":\"{:08X}\",\"integer\":{},\"class\":{},\"isPrivate\":{},\"isLoopback\":{},\"isLinkLocal\":{},\"isMulticast\":{},\"isBroadcast\":{},\"isDocumentation\":{},\"note\":{}}}",
        json_str(&ip_str(ip)),
        o[0], o[1], o[2], o[3],
        json_str(&ip_binary(ip)),
        json_str_arr(&bin_octets),
        ip,
        ip,
        json_str(ip_class(ip)),
        json_bool(is_private(ip)),
        json_bool(is_loopback(ip)),
        json_bool(is_link_local(ip)),
        json_bool(is_multicast(ip)),
        json_bool(is_broadcast(ip)),
        json_bool(is_documentation(ip)),
        json_str(&note),
    )
}

#[no_mangle]
pub extern "C" fn cn_ipv4(text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&ipv4_json(&text))
}

// ---------------------------------------------------------------------------
// 2. Subnetting
// ---------------------------------------------------------------------------

struct PrefixInfo {
    mask: u32,
    wildcard: u32,
    network: u32,
    broadcast: u32,
    first_host: u32,
    last_host: u32,
    total: u64,
    usable: u64,
}

fn prefix_info(ip: u32, prefix: u32) -> PrefixInfo {
    let mask = mask_of(prefix);
    let wildcard = !mask;
    let network = ip & mask;
    let broadcast = network | wildcard;
    let (first_host, last_host) = if prefix <= 30 {
        (network.wrapping_add(1), broadcast.wrapping_sub(1))
    } else if prefix == 31 {
        (network, broadcast)
    } else {
        (ip, ip)
    };
    let total = 1u64 << (32 - prefix);
    let usable = if prefix <= 30 { total - 2 } else { total };
    PrefixInfo {
        mask,
        wildcard,
        network,
        broadcast,
        first_host,
        last_host,
        total,
        usable,
    }
}

fn subnet_json(text: &str, prefix: u32) -> String {
    if prefix > 32 {
        return err(format!(
            "invalid prefix /{}: must be between 0 and 32",
            prefix
        ));
    }
    let ip = match parse_ipv4(text) {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    let info = prefix_info(ip, prefix);
    let class = ip_class(ip);
    let private = is_private(ip);
    let mut notes: Vec<String> = Vec::new();
    notes.push(format!(
        "Mask /{} ({}) keeps {} network bit(s) and {} host bit(s) ({} total addresses).",
        32 - (32 - prefix), // prefix, kept explicit for clarity
        ip_str(info.mask),
        prefix,
        32 - prefix,
        info.total
    ));
    match prefix {
        0 => notes.push(
            "Default route (/0): matches every IPv4 address; not a host assignment.".to_string(),
        ),
        31 => notes.push(
            "RFC 3021 point-to-point link: both addresses are usable hosts; there is no network or broadcast address.".to_string(),
        ),
        32 => notes.push(
            "Single-host route (/32): the address itself is the only usable host (host route / loopback).".to_string(),
        ),
        _ => notes.push(format!(
            "Usable host range {} – {} ({} hosts); network and broadcast addresses cannot be assigned to hosts.",
            ip_str(info.first_host),
            ip_str(info.last_host),
            info.usable
        )),
    }
    notes.push(format!(
        "Address class {} (classful first-octet range).",
        class
    ));
    if private {
        notes.push(
            "Private (RFC 1918) address space — not routed on the public Internet.".to_string(),
        );
    }
    format!(
        "{{\"ok\":true,\"ip\":{},\"prefix\":{},\"mask\":{},\"wildcard\":{},\"maskPrefix\":{},\"network\":{},\"broadcast\":{},\"firstHost\":{},\"lastHost\":{},\"totalAddresses\":{},\"usableHosts\":{},\"ipInt\":{},\"maskInt\":{},\"networkInt\":{},\"broadcastInt\":{},\"binary\":{{\"ip\":{},\"mask\":{},\"network\":{},\"broadcast\":{},\"firstHost\":{},\"lastHost\":{}}},\"class\":{},\"isPrivate\":{},\"range\":{},\"notes\":{}}}",
        json_str(&ip_str(ip)),
        prefix,
        json_str(&ip_str(info.mask)),
        json_str(&ip_str(info.wildcard)),
        json_str(&format!("/{}", prefix)),
        json_str(&ip_str(info.network)),
        json_str(&ip_str(info.broadcast)),
        json_str(&ip_str(info.first_host)),
        json_str(&ip_str(info.last_host)),
        info.total,
        info.usable,
        ip,
        info.mask,
        info.network,
        info.broadcast,
        json_str(&ip_binary(ip)),
        json_str(&ip_binary(info.mask)),
        json_str(&ip_binary(info.network)),
        json_str(&ip_binary(info.broadcast)),
        json_str(&ip_binary(info.first_host)),
        json_str(&ip_binary(info.last_host)),
        json_str(class),
        json_bool(private),
        json_str(&format!(
            "{} – {}",
            ip_str(info.network),
            ip_str(info.broadcast)
        )),
        json_str_arr(&notes),
    )
}

#[no_mangle]
pub extern "C" fn cn_subnet(text_len: u32, prefix: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&subnet_json(&text, prefix))
}

fn subnet_split_json(text: &str, base_prefix: u32, new_prefix: u32) -> String {
    if base_prefix > 32 {
        return err(format!(
            "invalid base prefix /{}: must be between 0 and 32",
            base_prefix
        ));
    }
    if new_prefix > 32 {
        return err(format!(
            "invalid new prefix /{}: must be between 0 and 32",
            new_prefix
        ));
    }
    if new_prefix < base_prefix {
        return err(format!(
            "new prefix /{} must be greater than or equal to base prefix /{}",
            new_prefix, base_prefix
        ));
    }
    let ip = match parse_ipv4(text) {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    let diff = new_prefix - base_prefix;
    if diff > 6 {
        return err(format!(
            "cannot split /{} into /{}: {} new bits would create {} subnets (maximum 64, at most 6 new bits)",
            base_prefix,
            new_prefix,
            diff,
            1u64 << diff.min(63)
        ));
    }
    let base_mask = mask_of(base_prefix);
    let base_network = ip & base_mask;
    let count = 1u64 << diff;
    let new_mask = mask_of(new_prefix);
    let new_size = 1u64 << (32 - new_prefix);
    let mut subs: Vec<String> = Vec::new();
    let mut i = 0u64;
    while i < count {
        let offset = match i.checked_mul(new_size) {
            Some(v) if v <= u32::MAX as u64 => v as u32,
            _ => 0,
        };
        let net = base_network.wrapping_add(offset);
        let bcast = net | !new_mask;
        let (first_host, last_host) = if new_prefix <= 30 {
            (net.wrapping_add(1), bcast.wrapping_sub(1))
        } else if new_prefix == 31 {
            (net, bcast)
        } else {
            (net, net)
        };
        let usable = if new_prefix <= 30 {
            new_size - 2
        } else {
            new_size
        };
        let cidr = format!("{}/{}", ip_str(net), new_prefix);
        subs.push(format!(
            "{{\"index\":{},\"network\":{},\"broadcast\":{},\"firstHost\":{},\"lastHost\":{},\"prefix\":{},\"cidr\":{},\"usableHosts\":{},\"totalAddresses\":{}}}",
            i,
            json_str(&ip_str(net)),
            json_str(&ip_str(bcast)),
            json_str(&ip_str(first_host)),
            json_str(&ip_str(last_host)),
            new_prefix,
            json_str(&cidr),
            usable,
            new_size,
        ));
        i += 1;
    }
    let mut notes: Vec<String> = Vec::new();
    notes.push(format!(
        "Split {} into {} equal subnets by borrowing {} bit(s) from the host part.",
        format!("{}/{}", ip_str(base_network), base_prefix),
        count,
        diff
    ));
    notes.push(format!(
        "Each subnet is /{} with {} addresses ({} usable hosts) and step size {}.",
        new_prefix,
        new_size,
        if new_prefix <= 30 {
            new_size - 2
        } else {
            new_size
        },
        new_size
    ));
    if new_prefix == 31 {
        notes.push(
            "RFC 3021 point-to-point subnets: both addresses in each /31 are usable hosts."
                .to_string(),
        );
    } else if new_prefix == 32 {
        notes.push("Each /32 subnet is a single-host route with one usable address.".to_string());
    }
    if is_private(ip) {
        notes.push(
            "Private (RFC 1918) address space — not routed on the public Internet.".to_string(),
        );
    }
    format!(
        "{{\"ok\":true,\"baseIp\":{},\"basePrefix\":{},\"newPrefix\":{},\"baseNetwork\":{},\"count\":{},\"subnets\":[{}],\"notes\":{}}}",
        json_str(&ip_str(ip)),
        base_prefix,
        new_prefix,
        json_str(&ip_str(base_network)),
        count,
        subs.join(","),
        json_str_arr(&notes),
    )
}

#[no_mangle]
pub extern "C" fn cn_subnet_split(text_len: u32, base_prefix: u32, new_prefix: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&subnet_split_json(&text, base_prefix, new_prefix))
}

// ---------------------------------------------------------------------------
// 3. Routing simulator (Distance Vector / Link-State)
// ---------------------------------------------------------------------------

#[derive(Clone, Copy)]
struct Edge {
    u: usize,
    v: usize,
    w: f64,
    up: bool,
}

struct Forwarding {
    node: usize,
    dest: usize,
    next_hop: i32,
    cost: f64,
}

struct Outcome {
    algo: &'static str,
    name: &'static str,
    path: Vec<usize>,
    cost: f64,
    reachable: bool,
    forwarding: Vec<Forwarding>,
    extra: String,
    notes: Vec<String>,
}

fn parse_down(text: &str, m: usize) -> Result<Vec<usize>, String> {
    let mut set: Vec<usize> = Vec::new();
    for tok in text.split(|c: char| c == ',' || c.is_whitespace()) {
        if tok.is_empty() {
            continue;
        }
        if !tok.bytes().all(|b| b.is_ascii_digit()) {
            return Err(format!(
                "invalid down link index \"{}\": must be a non-negative integer edge index",
                tok
            ));
        }
        let idx: usize = tok.parse().map_err(|_| {
            format!(
                "invalid down link index \"{}\": must be a non-negative integer edge index",
                tok
            )
        })?;
        if m == 0 || idx >= m {
            return Err(format!(
                "invalid down link index {}: valid edge indices are 0..{}",
                idx,
                m.saturating_sub(1)
            ));
        }
        if !set.contains(&idx) {
            set.push(idx);
        }
    }
    set.sort_unstable();
    Ok(set)
}

fn parse_edge_node(v: f32, n: usize, i: usize, which: &str) -> Result<usize, String> {
    if !v.is_finite() {
        return Err(format!("edge {} {} endpoint is not finite", i, which));
    }
    let r = v.round();
    if (v - r).abs() > 1e-6 {
        return Err(format!(
            "edge {} {} endpoint {} is not an integer node id",
            i, which, v
        ));
    }
    if r < 0.0 || r >= n as f32 {
        return Err(format!(
            "edge {} {} endpoint {} is out of range 0..{}",
            i,
            which,
            r as i64,
            n - 1
        ));
    }
    Ok(r as usize)
}

/// Cost array for JSON: unreachable (INF) becomes -1.
fn cost_json_arr(xs: &[f64]) -> String {
    let mut out = String::from("[");
    for (i, &x) in xs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        if x >= INF / 2.0 {
            out.push_str("-1");
        } else {
            out.push_str(&num(x));
        }
    }
    out.push(']');
    out
}

fn dv_tables_json(dist: &[Vec<f64>], nh: &[Vec<i32>]) -> String {
    let mut out = String::from("[");
    for i in 0..dist.len() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"node\":{},\"dist\":{},\"nextHop\":{}}}",
            i,
            cost_json_arr(&dist[i]),
            json_i32_arr(&nh[i])
        ));
    }
    out.push(']');
    out
}

fn dv_path(n: usize, src: usize, dst: usize, nh: &[Vec<i32>], reachable: bool) -> Vec<usize> {
    if !reachable {
        return Vec::new();
    }
    let mut path = vec![src];
    let mut cur = src;
    let mut seen = vec![false; n];
    seen[cur] = true;
    while cur != dst {
        let nxt = nh[cur][dst];
        if nxt < 0 {
            return Vec::new();
        }
        let nx = nxt as usize;
        if nx >= n || seen[nx] {
            return Vec::new();
        }
        seen[nx] = true;
        path.push(nx);
        cur = nx;
        if path.len() > n {
            return Vec::new();
        }
    }
    path
}

fn run_dv(n: usize, adj: &[Vec<f64>], src: usize, dst: usize, down_note: bool) -> Outcome {
    let mut dist = vec![vec![INF; n]; n];
    let mut nh = vec![vec![-1i32; n]; n];
    for i in 0..n {
        dist[i][i] = 0.0;
        nh[i][i] = i as i32;
        for v in 0..n {
            if v != i && adj[i][v] < INF / 2.0 {
                dist[i][v] = adj[i][v];
                nh[i][v] = v as i32;
            }
        }
    }

    let mut rounds: u32 = 0;
    let mut converged = false;
    let mut steps: Vec<String> = Vec::new();

    for round in 1..=64u32 {
        let prev_dist = dist.clone();
        let mut new_dist = dist.clone();
        let mut new_nh = nh.clone();
        let mut changed_nodes: Vec<u32> = Vec::new();
        let mut updates: Vec<String> = Vec::new();

        for i in 0..n {
            let mut node_changed = false;
            for d in 0..n {
                let old_cost = prev_dist[i][d];
                let old_nh = nh[i][d];
                let (mut best_cost, mut best_nh) = if d == i {
                    (0.0, i as i32)
                } else {
                    (old_cost, old_nh)
                };
                if d != i {
                    for v in 0..n {
                        if v == i || adj[i][v] >= INF / 2.0 {
                            continue;
                        }
                        let dv = prev_dist[v][d];
                        if dv >= INF / 2.0 {
                            continue;
                        }
                        let cand = adj[i][v] + dv;
                        let cand_nh = v as i32;
                        if best_cost >= INF / 2.0 {
                            best_cost = cand;
                            best_nh = cand_nh;
                        } else if cand < best_cost - EPS {
                            best_cost = cand;
                            best_nh = cand_nh;
                        } else if (cand - best_cost).abs() <= EPS && cand_nh < best_nh {
                            // Equal cost: prefer the smallest next-hop node id, keep cost stable.
                            best_nh = cand_nh;
                        }
                    }
                }
                let old_inf = old_cost >= INF / 2.0;
                let new_inf = best_cost >= INF / 2.0;
                let cost_changed =
                    old_inf != new_inf || (!old_inf && (old_cost - best_cost).abs() > EPS);
                let nh_changed = best_nh != old_nh;
                if cost_changed || nh_changed {
                    new_dist[i][d] = best_cost;
                    new_nh[i][d] = best_nh;
                    if !node_changed {
                        changed_nodes.push(i as u32);
                        node_changed = true;
                    }
                    let old_s = if old_inf {
                        "-1".to_string()
                    } else {
                        num(old_cost)
                    };
                    let new_s = if new_inf {
                        "-1".to_string()
                    } else {
                        num(best_cost)
                    };
                    updates.push(format!(
                        "{{\"node\":{},\"dest\":{},\"oldCost\":{},\"newCost\":{},\"via\":{}}}",
                        i, d, old_s, new_s, best_nh
                    ));
                }
            }
        }

        dist = new_dist;
        nh = new_nh;
        rounds = round;
        steps.push(format!(
            "{{\"round\":{},\"changedNodes\":{},\"updates\":[{}],\"tables\":{}}}",
            round,
            json_u32_arr(&changed_nodes),
            updates.join(","),
            dv_tables_json(&dist, &nh)
        ));
        if changed_nodes.is_empty() {
            converged = true;
            break;
        }
    }

    let reachable = dist[src][dst] < INF / 2.0;
    let mut path = dv_path(n, src, dst, &nh, reachable);
    let reachable = reachable && !path.is_empty();
    if !reachable {
        path.clear();
    }
    let cost = if reachable { dist[src][dst] } else { 0.0 };

    let mut forwarding: Vec<Forwarding> = Vec::new();
    for i in 0..n {
        for d in 0..n {
            if i == d {
                continue;
            }
            if dist[i][d] < INF / 2.0 && nh[i][d] >= 0 {
                forwarding.push(Forwarding {
                    node: i,
                    dest: d,
                    next_hop: nh[i][d],
                    cost: dist[i][d],
                });
            }
        }
    }

    let extra = format!(
        "\"rounds\":{},\"converged\":{},\"tablesFinal\":{},\"steps\":[{}]",
        rounds,
        json_bool(converged),
        dv_tables_json(&dist, &nh),
        steps.join(",")
    );

    let mut notes: Vec<String> = Vec::new();
    notes.push("Distance Vector (synchronous Bellman-Ford): every node exchanges its full distance table with direct neighbours each round; unreachable entries are -1.".to_string());
    if converged {
        notes.push(format!(
            "Converged after {} round(s): a round produced no changes.",
            rounds
        ));
    } else {
        notes.push("Stopped at the 64-round cap before convergence (count-to-infinity / slow propagation).".to_string());
    }
    if down_note {
        notes.push("Link(s) listed in down are failed: they are excluded from neighbour tables and their old routes are withdrawn.".to_string());
    }

    Outcome {
        algo: "dv",
        name: "Distance Vector (Bellman-Ford)",
        path,
        cost,
        reachable,
        forwarding,
        extra,
        notes,
    }
}

fn run_ls(n: usize, adj: &[Vec<f64>], src: usize, dst: usize, down_note: bool) -> Outcome {
    let mut dist = vec![INF; n];
    let mut prev = vec![-1i32; n];
    let mut visited = vec![false; n];
    dist[src] = 0.0;
    let mut settled_order: Vec<u32> = Vec::new();
    let mut steps: Vec<String> = Vec::new();

    for _ in 0..n {
        let mut pick: Option<usize> = None;
        for i in 0..n {
            if visited[i] || dist[i] >= INF / 2.0 {
                continue;
            }
            match pick {
                None => pick = Some(i),
                Some(b) => {
                    // Strict improvement with EPS; equal distances keep the smaller node id.
                    if dist[i] < dist[b] - EPS {
                        pick = Some(i);
                    }
                }
            }
        }
        let u = match pick {
            Some(x) => x,
            None => break,
        };
        visited[u] = true;
        let step_idx = settled_order.len();
        settled_order.push(u as u32);

        let mut updates: Vec<String> = Vec::new();
        for v in 0..n {
            if visited[v] || v == u || adj[u][v] >= INF / 2.0 {
                continue;
            }
            let nd = dist[u] + adj[u][v];
            let improved = dist[v] >= INF / 2.0 || nd < dist[v] - EPS;
            if improved {
                let old = dist[v];
                dist[v] = nd;
                prev[v] = u as i32;
                let old_s = if old >= INF / 2.0 {
                    "-1".to_string()
                } else {
                    num(old)
                };
                updates.push(format!(
                    "{{\"node\":{},\"oldCost\":{},\"newCost\":{},\"via\":{}}}",
                    v,
                    old_s,
                    num(nd),
                    u
                ));
            }
        }
        steps.push(format!(
            "{{\"step\":{},\"node\":{},\"dist\":{},\"prev\":{},\"updated\":[{}]}}",
            step_idx,
            u,
            cost_json_arr(&dist),
            json_i32_arr(&prev),
            updates.join(",")
        ));
    }

    let mut reachable = dist[dst] < INF / 2.0;
    let mut path: Vec<usize> = Vec::new();
    if reachable {
        let mut cur = dst;
        let mut seen = vec![false; n];
        let mut ok = true;
        loop {
            if seen[cur] {
                ok = false;
                break;
            }
            seen[cur] = true;
            path.push(cur);
            if cur == src {
                break;
            }
            let p = prev[cur];
            if p < 0 || p as usize >= n {
                ok = false;
                break;
            }
            cur = p as usize;
        }
        if ok {
            path.reverse();
        } else {
            path.clear();
            reachable = false;
        }
    }
    let cost = if reachable { dist[dst] } else { 0.0 };

    let mut tree_edges: Vec<String> = Vec::new();
    for &v_u in &settled_order {
        let v = v_u as usize;
        if v != src && prev[v] >= 0 {
            tree_edges.push(format!("[{},{}]", prev[v], v));
        }
    }

    let mut forwarding: Vec<Forwarding> = Vec::new();
    if reachable || dist.iter().any(|&x| x < INF / 2.0) {
        for d in 0..n {
            if d == src || dist[d] >= INF / 2.0 {
                continue;
            }
            let mut cur = d;
            let mut guard = 0usize;
            let mut hop: i32 = -1;
            let mut ok = true;
            loop {
                let p = prev[cur];
                if p < 0 || p as usize >= n {
                    ok = false;
                    break;
                }
                if p as usize == src {
                    hop = cur as i32;
                    break;
                }
                cur = p as usize;
                guard += 1;
                if guard > n {
                    ok = false;
                    break;
                }
            }
            if ok && hop >= 0 {
                forwarding.push(Forwarding {
                    node: src,
                    dest: d,
                    next_hop: hop,
                    cost: dist[d],
                });
            }
        }
    }

    let extra = format!(
        "\"settledOrder\":{},\"steps\":[{}],\"dist\":{},\"prev\":{},\"treeEdges\":[{}]",
        json_u32_arr(&settled_order),
        steps.join(","),
        cost_json_arr(&dist),
        json_i32_arr(&prev),
        tree_edges.join(",")
    );

    let mut notes: Vec<String> = Vec::new();
    notes.push("Link-State (Dijkstra) from the source: the lowest-cost unsettled node settles next, with ties broken by smallest node id; unreachable entries are -1.".to_string());
    notes.push(format!(
        "Shortest-path tree from node {} has {} settled node(s) and {} tree edge(s).",
        src,
        settled_order.len(),
        tree_edges.len()
    ));
    if down_note {
        notes.push("Link(s) listed in down are failed: they are removed from the topology before Dijkstra runs.".to_string());
    }

    Outcome {
        algo: "ls",
        name: "Link-State (Dijkstra)",
        path,
        cost,
        reachable,
        forwarding,
        extra,
        notes,
    }
}

fn route_core(
    n_u: u32,
    m_u: u32,
    vals: &[f32],
    algorithm: u32,
    src_u: u32,
    dst_u: u32,
    down_text: &str,
) -> String {
    if !(2..=16).contains(&n_u) {
        return err(format!(
            "invalid node count n={}: must be between 2 and 16",
            n_u
        ));
    }
    if !(1..=64).contains(&m_u) {
        return err(format!(
            "invalid edge count m={}: must be between 1 and 64",
            m_u
        ));
    }
    if algorithm > 1 {
        return err(format!(
            "invalid algorithm {}: use 0 (distance vector) or 1 (link-state)",
            algorithm
        ));
    }
    let n = n_u as usize;
    let m = m_u as usize;
    if src_u as usize >= n {
        return err(format!(
            "invalid source node {}: must be in 0..{}",
            src_u,
            n - 1
        ));
    }
    if dst_u as usize >= n {
        return err(format!(
            "invalid destination node {}: must be in 0..{}",
            dst_u,
            n - 1
        ));
    }
    let src = src_u as usize;
    let dst = dst_u as usize;
    if vals.len() < 3 * m {
        return err(format!(
            "not enough edge data: expected {} floats for {} edges",
            3 * m,
            m
        ));
    }
    let down = match parse_down(down_text, m) {
        Ok(d) => d,
        Err(e) => return err(e),
    };

    let mut edges: Vec<Edge> = Vec::with_capacity(m);
    for i in 0..m {
        let base = 3 * i;
        let u = match parse_edge_node(vals[base], n, i, "u") {
            Ok(v) => v,
            Err(e) => return err(e),
        };
        let v = match parse_edge_node(vals[base + 1], n, i, "v") {
            Ok(v) => v,
            Err(e) => return err(e),
        };
        let wf = vals[base + 2];
        if !wf.is_finite() || wf <= 0.0 || wf > 1_000_000.0 {
            return err(format!(
                "invalid weight for edge {}: must be finite and in (0, 1e6] (got {})",
                i, wf
            ));
        }
        edges.push(Edge {
            u,
            v,
            w: wf as f64,
            up: !down.contains(&i),
        });
    }

    let mut adj = vec![vec![INF; n]; n];
    for e in &edges {
        if !e.up || e.u == e.v {
            continue;
        }
        if e.w < adj[e.u][e.v] {
            adj[e.u][e.v] = e.w;
            adj[e.v][e.u] = e.w;
        }
    }

    let down_note = !down.is_empty();
    let outcome = if algorithm == 0 {
        run_dv(n, &adj, src, dst, down_note)
    } else {
        run_ls(n, &adj, src, dst, down_note)
    };

    let down_u32: Vec<u32> = down.iter().map(|&x| x as u32).collect();
    let path_u32: Vec<u32> = outcome.path.iter().map(|&x| x as u32).collect();
    let mut s = String::new();
    s.push_str("{\"ok\":true,");
    s.push_str(&format!("\"algorithm\":{},", json_str(outcome.algo)));
    s.push_str(&format!("\"algorithmName\":{},", json_str(outcome.name)));
    s.push_str(&format!("\"n\":{},\"edges\":[", n));
    for (i, e) in edges.iter().enumerate() {
        if i > 0 {
            s.push(',');
        }
        s.push_str(&format!(
            "{{\"i\":{},\"u\":{},\"v\":{},\"w\":{},\"up\":{}}}",
            i,
            e.u,
            e.v,
            num(e.w),
            json_bool(e.up)
        ));
    }
    s.push_str("],");
    s.push_str(&format!("\"src\":{},\"dst\":{},", src, dst));
    s.push_str(&format!("\"down\":{},", json_u32_arr(&down_u32)));
    s.push_str(&format!("\"reachable\":{},", json_bool(outcome.reachable)));
    s.push_str(&format!("\"path\":{},", json_u32_arr(&path_u32)));
    s.push_str(&format!(
        "\"pathCost\":{},",
        if outcome.reachable {
            num(outcome.cost)
        } else {
            "-1".to_string()
        }
    ));
    s.push_str(&format!(
        "\"hops\":{},",
        if outcome.reachable {
            outcome.path.len().saturating_sub(1)
        } else {
            0
        }
    ));
    s.push_str("\"forwarding\":[");
    for (i, f) in outcome.forwarding.iter().enumerate() {
        if i > 0 {
            s.push(',');
        }
        s.push_str(&format!(
            "{{\"node\":{},\"dest\":{},\"nextHop\":{},\"cost\":{}}}",
            f.node,
            f.dest,
            f.next_hop,
            num(f.cost)
        ));
    }
    s.push_str("],");
    s.push_str(&outcome.extra);
    s.push_str(&format!(",\"notes\":{}", json_str_arr(&outcome.notes)));
    s.push('}');
    s
}

#[no_mangle]
pub extern "C" fn cn_route(n: u32, m: u32, algorithm: u32, src: u32, dst: u32) -> u32 {
    let text = read_text_from_global();
    let need = (m as usize).saturating_mul(3);
    let vals = read_in(need);
    publish(&route_core(n, m, vals, algorithm, src, dst, &text))
}

/// Helper: exports that take no text length read the full CN_TEXT buffer only
/// when they need it; cn_route gets its text length from the separate helper
/// below (it shares CN_TEXT with the down-link list).
fn read_text_from_global() -> String {
    // cn_route has no text_len argument in the ABI; the shared text buffer is
    // scanned up to its first NUL byte (or the 128 KiB cap).
    let mut len = 0usize;
    let bytes = read_text(super::CN_TEXT_CAP);
    let raw = bytes.as_bytes();
    // read_text is lossy UTF-8, so re-read raw bytes through CN_TEXT via a
    // small helper to find the NUL terminator written by the caller.
    let _ = raw;
    unsafe {
        let ptr = super::cn_text_ptr();
        while len < super::CN_TEXT_CAP && *ptr.add(len) != 0 {
            len += 1;
        }
    }
    read_text(len)
}

// ---------------------------------------------------------------------------
// 4. Longest Prefix Match (LPM) forwarding table
// ---------------------------------------------------------------------------
// CN_TEXT format: first line = destination IPv4 address, following lines =
// CIDR entries ("10.0.0.0/8", optional " via <name>" ignored). Blank lines and
// lines starting with '#' are ignored. Longest prefix wins; ties go to the
// first entry in table order (administrative preference is the operator's job).

struct LpmEntry {
    raw: String,
    network: u32,
    prefix: u32,
    matches: bool,
}

fn parse_cidr(line: &str) -> Result<(u32, u32), String> {
    let mut parts = line.splitn(2, '/');
    let ip_part = parts.next().unwrap_or("").trim();
    let prefix_part = match parts.next() {
        Some(p) => p.trim(),
        None => {
            return Err(format!(
                "invalid route \"{}\": expected CIDR like 10.0.0.0/8",
                line.trim()
            ))
        }
    };
    let ip = parse_ipv4(ip_part)?;
    if prefix_part.is_empty() || !prefix_part.bytes().all(|b| b.is_ascii_digit()) {
        return Err(format!(
            "invalid route \"{}\": prefix length must be an integer 0..32",
            line.trim()
        ));
    }
    let prefix: u32 = prefix_part.parse().map_err(|_| {
        format!(
            "invalid route \"{}\": prefix length must be an integer 0..32",
            line.trim()
        )
    })?;
    if prefix > 32 {
        return Err(format!(
            "invalid route \"{}\": prefix /{} is out of range 0..32",
            line.trim(),
            prefix
        ));
    }
    Ok((ip & mask_of(prefix), prefix))
}

fn lpm_core(text: &str) -> String {
    let mut lines = text.lines();
    let dst_line = loop {
        match lines.next() {
            Some(l) => {
                let t = l.trim();
                if !t.is_empty() && !t.starts_with('#') {
                    break t.to_string();
                }
            }
            None => return err("missing destination address (first line of input)"),
        }
    };
    let dst = match parse_ipv4(&dst_line) {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    let mut entries: Vec<LpmEntry> = Vec::new();
    for line in lines {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') {
            continue;
        }
        // allow "CIDR via X" or "CIDR dev X" — only the CIDR is used.
        let cidr_tok = t.split_whitespace().next().unwrap_or(t);
        let (network, prefix) = match parse_cidr(cidr_tok) {
            Ok(v) => v,
            Err(e) => return err(e),
        };
        let mask = mask_of(prefix);
        entries.push(LpmEntry {
            raw: format!("{}/{}", ip_str(network), prefix),
            network,
            prefix,
            matches: (dst & mask) == network,
        });
    }
    if entries.is_empty() {
        return err("no routes supplied: add at least one CIDR entry (e.g. 0.0.0.0/0)");
    }
    let mut best: Option<usize> = None;
    let mut match_count = 0u32;
    let mut best_prefix = 0u32;
    for (i, e) in entries.iter().enumerate() {
        if !e.matches {
            continue;
        }
        match_count += 1;
        if best.is_none() || e.prefix > best_prefix {
            best = Some(i);
            best_prefix = e.prefix;
        }
    }

    let entries_json: Vec<String> = entries
        .iter()
        .map(|e| {
            format!(
                "{{\"cidr\":{},\"network\":{},\"prefix\":{},\"mask\":{},\"matches\":{}}}",
                json_str(&e.raw),
                json_str(&ip_str(e.network)),
                e.prefix,
                json_str(&ip_str(mask_of(e.prefix))),
                json_bool(e.matches)
            )
        })
        .collect();

    let (best_json, decision, best_nh) = match best {
        Some(i) => {
            let e = &entries[i];
            (
                format!(
                    "{{\"index\":{},\"cidr\":{},\"network\":{},\"prefix\":{},\"matchBits\":{}}}",
                    i,
                    json_str(&e.raw),
                    json_str(&ip_str(e.network)),
                    e.prefix,
                    e.prefix
                ),
                format!(
                    "Longest match is {} (/{}) — it matches the first {} bit(s) of {} and beats every shorter matching route.",
                    e.raw, e.prefix, e.prefix, ip_str(dst)
                ),
                ip_str(e.network),
            )
        }
        None => (
            "null".to_string(),
            format!(
                "No route matches {} — the router has no matching entry and would drop the packet (or use a default route 0.0.0.0/0 if present).",
                ip_str(dst)
            ),
            String::new(),
        ),
    };
    let _ = best_nh;
    format!(
        "{{\"ok\":true,\"dst\":{},\"entries\":[{}],\"matchedCount\":{},\"best\":{},\"decision\":{}}}",
        json_str(&ip_str(dst)),
        entries_json.join(","),
        match_count,
        best_json,
        json_str(&decision)
    )
}

#[no_mangle]
pub extern "C" fn cn_lpm(text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&lpm_core(&text))
}

// ---------------------------------------------------------------------------
// 5. NAT / NAPT (outbound SNAT + inbound DNAT by port)
// ---------------------------------------------------------------------------
// Table: private host:port  <->  public 203.0.113.5:port (40001, 40002, …).
// One public IP is shared by every internal host using port multiplexing.

struct NatMap {
    priv_host: String,
    priv_port: u32,
    pub_port: u32,
    dst_ip: String,
    dst_port: u32,
}

static mut NAT_TABLE: Vec<NatMap> = Vec::new();
static mut NAT_NEXT_PORT: u32 = 0;

const NAT_PUBLIC_IP: &str = "203.0.113.5";
const NAT_PORT_BASE: u32 = 40001;
const NAT_PORT_MAX: u32 = 65535;

#[no_mangle]
pub extern "C" fn cn_nat_reset() -> u32 {
    unsafe {
        NAT_TABLE = Vec::new();
        NAT_NEXT_PORT = NAT_PORT_BASE;
    }
    publish("{\"ok\":true,\"entries\":[],\"nextPort\":40001}")
}

fn nat_entries_json(entries: &[NatMap]) -> String {
    entries
        .iter()
        .map(|m| {
            format!(
                "{{\"privateHost\":{},\"privatePort\":{},\"publicIp\":{},\"publicPort\":{},\"dstIp\":{},\"dstPort\":{}}}",
                json_str(&m.priv_host),
                m.priv_port,
                json_str(NAT_PUBLIC_IP),
                m.pub_port,
                json_str(&m.dst_ip),
                m.dst_port
            )
        })
        .collect::<Vec<_>>()
        .join(",")
}

fn parse_host_port(text: &str, what: &str) -> Result<(String, u32), String> {
    let s = text.trim();
    let (host, port_s) = match s.rsplit_once(':') {
        Some(v) => v,
        None => return Err(format!("invalid {} \"{}\": expected IP:port", what, s)),
    };
    let ip = parse_ipv4(host)?;
    let port: u32 = port_s.trim().parse().map_err(|_| {
        format!(
            "invalid {} port \"{}\": must be 1..65535",
            what,
            port_s.trim()
        )
    })?;
    if port == 0 || port > 65535 {
        return Err(format!("invalid {} port {}: must be 1..65535", what, port));
    }
    Ok((ip_str(ip), port))
}

fn nat_out_core(priv_host: u32, priv_port: u32, text: &str) -> String {
    let host = ip_str(priv_host);
    if !is_private(priv_host) {
        return err(format!(
            "host {} is not a private (RFC 1918) address — NAT only translates inside-local addresses",
            host
        ));
    }
    if priv_port == 0 || priv_port > 65535 {
        return err(format!(
            "invalid private port {}: must be 1..65535",
            priv_port
        ));
    }
    let (dst_ip, dst_port) = match parse_host_port(text, "destination") {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    let table = unsafe { &mut *std::ptr::addr_of_mut!(NAT_TABLE) };
    let next = unsafe { &mut *std::ptr::addr_of_mut!(NAT_NEXT_PORT) };
    if *next < NAT_PORT_BASE {
        *next = NAT_PORT_BASE;
    }
    // Existing mapping for the same private host:port is reused (same public port).
    let existing_pub = table
        .iter()
        .find(|m| m.priv_host == host && m.priv_port == priv_port)
        .map(|m| m.pub_port);
    if let Some(pub_port) = existing_pub {
        if let Some(m) = table
            .iter_mut()
            .find(|m| m.priv_host == host && m.priv_port == priv_port)
        {
            m.dst_ip = dst_ip.clone();
            m.dst_port = dst_port;
        }
        return format!(
            "{{\"ok\":true,\"action\":\"out\",\"created\":false,\"private\":{{\"host\":{},\"port\":{}}},\"public\":{{\"ip\":{},\"port\":{}}},\"dst\":{{\"ip\":{},\"port\":{}}},\"entries\":[{}],\"note\":{}}}",
            json_str(&host),
            priv_port,
            json_str(NAT_PUBLIC_IP),
            pub_port,
            json_str(&dst_ip),
            dst_port,
            nat_entries_json(table),
            json_str(&format!(
                "Reused existing mapping {}:{} → {}:{} (port-restricted NAPT keeps one public port per flow).",
                host, priv_port, NAT_PUBLIC_IP, pub_port
            ))
        );
    }
    if *next > NAT_PORT_MAX {
        return err("NAT port pool exhausted (no free public ports)");
    }
    let pub_port = *next;
    *next += 1;
    table.push(NatMap {
        priv_host: host.clone(),
        priv_port,
        pub_port,
        dst_ip: dst_ip.clone(),
        dst_port,
    });
    format!(
        "{{\"ok\":true,\"action\":\"out\",\"created\":true,\"private\":{{\"host\":{},\"port\":{}}},\"public\":{{\"ip\":{},\"port\":{}}},\"dst\":{{\"ip\":{},\"port\":{}}},\"entries\":[{}],\"note\":{}}}",
        json_str(&host),
        priv_port,
        json_str(NAT_PUBLIC_IP),
        pub_port,
        json_str(&dst_ip),
        dst_port,
        nat_entries_json(table),
        json_str(&format!(
            "SNAT/NAPT: rewrote source {}:{} to public {}:{} and recorded the mapping; the reply to {}:{} can now be translated back.",
            host, priv_port, NAT_PUBLIC_IP, pub_port, NAT_PUBLIC_IP, pub_port
        ))
    )
}

#[no_mangle]
pub extern "C" fn cn_nat_out(priv_host: u32, priv_port: u32, text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&nat_out_core(priv_host, priv_port, &text))
}

fn nat_in_core(public_port: u32, text: &str) -> String {
    let (src_ip, src_port) = match parse_host_port(text, "source") {
        Ok(v) => v,
        Err(e) => return err(e),
    };
    let table = unsafe { &*std::ptr::addr_of!(NAT_TABLE) };
    if public_port == 0 || public_port > 65535 {
        return err(format!(
            "invalid public port {}: must be 1..65535",
            public_port
        ));
    }
    match table.iter().find(|m| m.pub_port == public_port) {
        Some(m) => format!(
            "{{\"ok\":true,\"action\":\"in\",\"dropped\":false,\"public\":{{\"ip\":{},\"port\":{}}},\"dst\":{{\"ip\":{},\"port\":{}}},\"private\":{{\"host\":{},\"port\":{}}},\"src\":{{\"ip\":{},\"port\":{}}},\"internal\":true,\"entries\":[{}],\"note\":{}}}",
            json_str(NAT_PUBLIC_IP),
            public_port,
            json_str(NAT_PUBLIC_IP),
            public_port,
            json_str(&m.priv_host),
            m.priv_port,
            json_str(&src_ip),
            src_port,
            nat_entries_json(table),
            json_str(&format!(
                "DNAT: inbound packet to {}:{} matched the table and was forwarded to internal host {}:{}.",
                NAT_PUBLIC_IP, public_port, m.priv_host, m.priv_port
            ))
        ),
        None => format!(
            "{{\"ok\":true,\"action\":\"drop\",\"dropped\":true,\"public\":{{\"ip\":{},\"port\":{}}},\"dst\":null,\"private\":null,\"src\":{{\"ip\":{},\"port\":{}}},\"internal\":false,\"entries\":[{}],\"note\":{}}}",
            json_str(NAT_PUBLIC_IP),
            public_port,
            json_str(&src_ip),
            src_port,
            nat_entries_json(table),
            json_str(&format!(
                "No mapping for public port {} — the NAT drops the unsolicited inbound packet (no forwarding rule exists).",
                public_port
            ))
        ),
    }
}

#[no_mangle]
pub extern "C" fn cn_nat_in(public_port: u32, text_len: u32) -> u32 {
    let text = read_text(text_len as usize);
    publish(&nat_in_core(public_port, &text))
}

// ---------------------------------------------------------------------------
// Unit tests (pure cores)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn has(j: &str, needle: &str) -> bool {
        j.contains(needle)
    }

    #[test]
    fn ipv4_analysis() {
        let j = ipv4_json("192.168.1.10");
        assert!(has(&j, "\"ok\":true"));
        assert!(has(&j, "\"isPrivate\":true"));
        assert!(has(
            &j,
            "\"binary\":\"11000000.10101000.00000001.00001010\""
        ));
        let j = ipv4_json("8.8.8.8");
        assert!(has(&j, "\"isPrivate\":false"));
        assert!(has(&j, "\"class\":\"A\""));
        assert!(has(&ipv4_json("999.1.1.1"), "\"ok\":false"));
        assert!(has(&ipv4_json("1.2.3"), "\"ok\":false"));
    }

    #[test]
    fn subnet_basics() {
        let j = subnet_json("192.168.1.130", 26);
        assert!(has(&j, "\"network\":\"192.168.1.128\""));
        assert!(has(&j, "\"broadcast\":\"192.168.1.191\""));
        assert!(has(&j, "\"firstHost\":\"192.168.1.129\""));
        assert!(has(&j, "\"lastHost\":\"192.168.1.190\""));
        assert!(has(&j, "\"usableHosts\":62"));
        assert!(has(&j, "\"totalAddresses\":64"));
        assert!(has(&subnet_json("10.0.0.1", 33), "\"ok\":false"));
        let j31 = subnet_json("10.0.0.1", 31);
        assert!(has(&j31, "\"usableHosts\":2"));
        let j32 = subnet_json("10.0.0.1", 32);
        assert!(has(&j32, "\"usableHosts\":1"));
    }

    #[test]
    fn subnet_split() {
        let j = subnet_split_json("192.168.1.0", 24, 26);
        assert!(has(&j, "\"count\":4"));
        assert!(has(&j, "192.168.1.192/26"));
        assert!(has(&j, "192.168.1.128/26"));
        assert!(has(&j, "\"usableHosts\":62"));
        assert!(has(
            &subnet_split_json("192.168.1.0", 26, 24),
            "\"ok\":false"
        ));
        assert!(has(
            &subnet_split_json("192.168.1.0", 8, 24),
            "\"ok\":false"
        ));
    }

    #[test]
    fn routing_dv_and_ls_agree() {
        // 0-1 (1), 1-2 (2), 0-2 (5), 2-3 (1), 1-3 (7)
        let vals: Vec<f32> = vec![
            0.0, 1.0, 1.0, 1.0, 2.0, 2.0, 0.0, 2.0, 5.0, 2.0, 3.0, 1.0, 1.0, 3.0, 7.0,
        ];
        let dv = route_core(4, 5, &vals, 0, 0, 3, "");
        let ls = route_core(4, 5, &vals, 1, 0, 3, "");
        assert!(has(&dv, "\"path\":[0,1,2,3]"));
        assert!(has(&dv, "\"pathCost\":4"));
        assert!(has(&ls, "\"path\":[0,1,2,3]"));
        assert!(has(&ls, "\"pathCost\":4"));
        // take link 2-3 down → path 0-1-2 cannot reach 3 (1-3 costs 7: 0-1-3 = 8)
        let dv2 = route_core(4, 5, &vals, 0, 0, 3, "3");
        assert!(has(&dv2, "\"path\":[0,1,3]"));
        assert!(has(&dv2, "\"pathCost\":8"));
        let ls2 = route_core(4, 5, &vals, 1, 0, 3, "3");
        assert!(has(&ls2, "\"path\":[0,1,3]"));
        // invalid inputs
        assert!(has(&route_core(1, 5, &vals, 0, 0, 0, ""), "\"ok\":false"));
        assert!(has(&route_core(4, 5, &vals, 2, 0, 0, ""), "\"ok\":false"));
        assert!(has(&route_core(4, 5, &vals, 0, 0, 9, ""), "\"ok\":false"));
    }

    #[test]
    fn lpm_picks_longest_prefix() {
        let text = "10.1.2.3\n0.0.0.0/0\n10.0.0.0/8\n10.1.0.0/16\n10.1.2.0/24\n";
        let j = lpm_core(text);
        assert!(has(&j, "\"ok\":true"));
        assert!(has(&j, "\"cidr\":\"10.1.2.0/24\""));
        assert!(has(&j, "\"matchedCount\":4"));
        let j2 = lpm_core("8.8.8.8\n0.0.0.0/0\n10.0.0.0/8\n");
        assert!(has(&j2, "\"cidr\":\"0.0.0.0/0\""));
        let j3 = lpm_core("8.8.8.8\n10.0.0.0/8\n10.1.0.0/16\n");
        assert!(has(&j3, "\"best\":null"));
        assert!(has(&lpm_core("bad\n10.0.0.0/8\n"), "\"ok\":false"));
        assert!(has(&lpm_core("10.0.0.1\n"), "\"ok\":false"));
    }

    #[test]
    fn nat_out_and_in() {
        // Use private text directly; avoid shared NAT state races by running the pure cores.
        let out = nat_out_core(0xc0a8_0102, 51000, "93.184.216.34:80");
        assert!(has(&out, "\"ok\":true"));
        assert!(has(&out, "\"created\":true"));
        assert!(has(&out, "\"port\":40001"));
        // Inbound translation for that mapping.
        let inn = nat_in_core(40001, "93.184.216.34:80");
        assert!(has(&inn, "\"action\":\"in\""));
        assert!(has(&inn, "\"host\":\"192.168.1.2\""));
        assert!(has(&inn, "\"port\":51000"));
        assert!(!has(
            &nat_in_core(40002, "93.184.216.34:80"),
            "\"action\":\"in\""
        ));
        assert!(has(
            &nat_out_core(0x0808_0808, 51000, "1.1.1.1:80"),
            "\"ok\":false"
        ));
    }
}
