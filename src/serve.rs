//! Web UI server — hand-rolled HTTP/1.1 on `std::net::TcpListener`,
//! one worker thread per connection, still zero dependencies.
//!
//! Routes:
//!   GET /                          showcase dashboard (src/showcase.html)
//!   GET /api/health                {"status":"ok",...}
//!   GET /api/stats?path=PATH       codebase statistics as JSON
//!   GET /api/search?q=Q&path=P&ignore_case=true
//!   GET /api/dupes?path=PATH       duplicate groups as JSON
//!   GET /api/game/snake/new|state|move?sid=..&dir=..
//!   GET /api/game/guess/new, /api/game/guess?sid=..&value=..
//!   GET /api/game/reaction/new|status|click?sid=..
//!
//! Game state lives in `AppState` (mutex-guarded maps keyed by session
//! id, created by the `new` endpoints and passed as `?sid=`). It binds
//! to 127.0.0.1 by default: a local developer/demo tool, not a public
//! server (no auth, filesystem paths pass through, state is in-memory).

use crate::cli::ServeArgs;
use crate::error::{Result, RushError};
use crate::games::{seed_rng, GuessGame, ReactionGame, SnakeGame};
use crate::util::{json_escape, parallel_map, thread_count, HumanSize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MAX_MATCHES: usize = 200;
const PAGE: &str = include_str!("showcase.html");

/// Everything a connection needs: the filesystem root for the Lab tools
/// plus the in-memory game sessions.
pub struct AppState {
    pub root: PathBuf,
    snake: Mutex<HashMap<String, SnakeGame>>,
    guess: Mutex<HashMap<String, GuessGame>>,
    reaction: Mutex<HashMap<String, ReactionGame>>,
}

impl AppState {
    pub fn new(root: PathBuf) -> Self {
        AppState {
            root,
            snake: Mutex::new(HashMap::new()),
            guess: Mutex::new(HashMap::new()),
            reaction: Mutex::new(HashMap::new()),
        }
    }

    fn next_sid() -> String {
        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let n = COUNTER.fetch_add(1, Ordering::Relaxed);
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos() as u64)
            .unwrap_or(0);
        format!("{nanos:x}-{n}")
    }
}

pub fn run(args: ServeArgs) -> Result<i32> {
    let addr = format!("{}:{}", args.host, args.port);
    let listener = TcpListener::bind(&addr).map_err(|e| RushError::io(PathBuf::from(&addr), e))?;
    let state = Arc::new(AppState::new(args.path.clone()));
    println!("🦀 RustRush showcase:  http://{addr}/");
    println!("   Serving root: {}", args.path.display());
    println!("   Press Ctrl-C to stop.");
    for stream in listener.incoming() {
        match stream {
            Ok(stream) => {
                let state = Arc::clone(&state);
                std::thread::spawn(move || handle_connection(stream, state));
            }
            Err(e) => eprintln!("rustrush serve: accept error: {e}"),
        }
    }
    Ok(0)
}

fn handle_connection(mut stream: TcpStream, state: Arc<AppState>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let Ok(read_side) = stream.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(read_side);

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    loop {
        let mut line = String::new();
        match reader.read_line(&mut line) {
            Ok(0) | Ok(_) if line == "\r\n" || line.is_empty() => break,
            Ok(_) => continue,
            Err(_) => return,
        }
    }

    let mut parts = request_line.split_whitespace();
    let (Some(method), Some(target)) = (parts.next(), parts.next()) else {
        let _ = write_response(
            &mut stream,
            400,
            "text/plain",
            "Bad Request: missing method/target\n",
        );
        return;
    };
    let (status, content_type, body) = route(method, target, &state);
    let _ = write_response(&mut stream, status, content_type, &body);
}

fn write_response(
    stream: &mut TcpStream,
    status: u16,
    content_type: &str,
    body: &str,
) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        404 => "Not Found",
        405 => "Method Not Allowed",
        _ => "Internal Server Error",
    };
    let header = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(header.as_bytes())?;
    stream.write_all(body.as_bytes())?;
    stream.flush()
}

fn route(method: &str, target: &str, state: &AppState) -> (u16, &'static str, String) {
    let (path, query) = match target.split_once('?') {
        Some((p, q)) => (p, q),
        None => (target, ""),
    };
    let params = parse_query(query);
    let root = &state.root;

    match (method, path) {
        ("GET", "/" | "/index.html") => (200, "text/html; charset=utf-8", dashboard(root)),
        ("GET", "/api/health") => (
            200,
            "application/json",
            "{\"status\":\"ok\",\"service\":\"rustrush\",\"version\":\"1.0.0\"}".to_string(),
        ),
        ("GET", "/api/stats") => stats_json(&params, root),
        ("GET", "/api/search") => search_json(&params, root),
        ("GET", "/api/dupes") => dupes_json(&params, root),
        ("GET", p) if p.starts_with("/api/game/") => game_route(p, &params, state),
        (_, p) if p.starts_with("/api/") => (
            404,
            "application/json",
            "{\"error\":\"route not found — try /api/health, /api/stats, /api/search, /api/dupes, /api/game/snake/new\"}"
                .to_string(),
        ),
        _ => (404, "text/plain", "Not Found\n".to_string()),
    }
}

fn with_sid(sid: &str, json_object: &str) -> String {
    // json_object is a complete {...} object; splice the sid in first.
    format!("{{\"sid\":\"{}\",{}", json_escape(sid), &json_object[1..])
}

fn sid_param(params: &HashMap<String, String>) -> Option<&str> {
    params
        .get("sid")
        .map(|s| s.as_str())
        .filter(|s| !s.is_empty())
}

fn game_route(
    path: &str,
    params: &HashMap<String, String>,
    state: &AppState,
) -> (u16, &'static str, String) {
    match path {
        "/api/game/snake/new" => {
            let sid = AppState::next_sid();
            let game = SnakeGame::new(seed_rng());
            let body = with_sid(&sid, &game.to_json());
            state.snake.lock().unwrap().insert(sid, game);
            (200, "application/json", body)
        }
        "/api/game/snake/state" | "/api/game/snake/move" => {
            let Some(sid) = sid_param(params) else {
                return error_json(400, "missing query parameter 'sid'");
            };
            let mut games = state.snake.lock().unwrap();
            match games.get_mut(sid) {
                Some(game) => {
                    if path.ends_with("/move") {
                        game.set_dir(params.get("dir").map(|s| s.as_str()).unwrap_or("keep"));
                        game.step();
                    }
                    (200, "application/json", with_sid(sid, &game.to_json()))
                }
                None => error_json(404, "unknown snake session — start a new game"),
            }
        }
        "/api/game/guess/new" => {
            let sid = AppState::next_sid();
            let game = GuessGame::new(&mut seed_rng());
            let body = with_sid(&sid, &game.to_json_new());
            state.guess.lock().unwrap().insert(sid, game);
            (200, "application/json", body)
        }
        "/api/game/guess" => {
            let Some(sid) = sid_param(params) else {
                return error_json(400, "missing query parameter 'sid'");
            };
            let Some(value) = params.get("value").and_then(|v| v.parse::<u32>().ok()) else {
                return error_json(400, "missing/invalid query parameter 'value' (1..=100)");
            };
            let mut games = state.guess.lock().unwrap();
            match games.get_mut(sid) {
                Some(game) => {
                    let result = game.guess(value);
                    (
                        200,
                        "application/json",
                        with_sid(sid, &game.to_json_result(result)),
                    )
                }
                None => error_json(404, "unknown guessing session — start a new game"),
            }
        }
        "/api/game/reaction/new" => {
            let sid = AppState::next_sid();
            let game = ReactionGame::new(&mut seed_rng());
            let body = with_sid(&sid, &game.to_json(Some("waiting")));
            state.reaction.lock().unwrap().insert(sid, game);
            (200, "application/json", body)
        }
        "/api/game/reaction/status" => match sid_param(params) {
            Some(sid) => match state.reaction.lock().unwrap().get(sid) {
                Some(game) => (200, "application/json", with_sid(sid, &game.to_json(None))),
                None => error_json(404, "unknown reaction session — start a new game"),
            },
            None => error_json(400, "missing query parameter 'sid'"),
        },
        "/api/game/reaction/click" => match sid_param(params) {
            Some(sid) => {
                let mut games = state.reaction.lock().unwrap();
                match games.get_mut(sid) {
                    Some(game) => {
                        let (status, _) = game.click();
                        (
                            200,
                            "application/json",
                            with_sid(sid, &game.to_json(Some(status))),
                        )
                    }
                    None => error_json(404, "unknown reaction session — start a new game"),
                }
            }
            None => error_json(400, "missing query parameter 'sid'"),
        },
        _ => error_json(404, "unknown game route"),
    }
}

fn resolve(params: &HashMap<String, String>, root: &std::path::Path) -> PathBuf {
    match params.get("path") {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => root.to_path_buf(),
    }
}

fn error_json(status: u16, msg: &str) -> (u16, &'static str, String) {
    (
        status,
        "application/json",
        format!("{{\"error\":\"{}\"}}", json_escape(msg)),
    )
}

fn stats_json(
    params: &HashMap<String, String>,
    root: &std::path::Path,
) -> (u16, &'static str, String) {
    let path = resolve(params, root);
    match crate::stats::collect(&path, None, thread_count(None)) {
        Ok(r) => {
            let mut ext_rows = String::new();
            for row in &r.by_ext {
                if !ext_rows.is_empty() {
                    ext_rows.push(',');
                }
                ext_rows.push_str(&format!(
                    "{{\"ext\":\"{}\",\"files\":{},\"lines\":{},\"size\":{},\"size_human\":\"{}\"}}",
                    json_escape(&row.ext),
                    row.files,
                    row.lines,
                    row.bytes,
                    row.bytes.human()
                ));
            }
            let mut largest = String::new();
            for (p, bytes) in r.largest.iter().take(8) {
                if !largest.is_empty() {
                    largest.push(',');
                }
                largest.push_str(&format!(
                    "{{\"path\":\"{}\",\"size\":{},\"size_human\":\"{}\"}}",
                    json_escape(&p.display().to_string()),
                    bytes,
                    bytes.human()
                ));
            }
            let body = format!(
                "{{\"path\":\"{}\",\"files\":{},\"lines\":{},\"words\":{},\"bytes\":{},\"bytes_human\":\"{}\",\"by_extension\":[{}],\"largest\":[{}]}}",
                json_escape(&path.display().to_string()),
                r.files,
                r.lines,
                r.words,
                r.bytes,
                r.bytes.human(),
                ext_rows,
                largest
            );
            (200, "application/json", body)
        }
        Err(e) => error_json(400, &e.to_string()),
    }
}

fn search_json(
    params: &HashMap<String, String>,
    root: &std::path::Path,
) -> (u16, &'static str, String) {
    let Some(q) = params.get("q").filter(|s| !s.is_empty()) else {
        return error_json(400, "missing query parameter 'q'");
    };
    let ignore_case = matches!(
        params
            .get("ignore_case")
            .map(|s| s.to_lowercase())
            .as_deref(),
        Some("1" | "true" | "yes")
    );
    let path = resolve(params, root);
    let files = match crate::walker::collect_files(&path, None) {
        Ok(f) => f,
        Err(e) => return error_json(400, &e.to_string()),
    };
    let threads = thread_count(None);
    let mut groups = parallel_map(&files, threads, |p| {
        crate::search::search_file(p, q, ignore_case)
    });
    let total: usize = groups.iter().map(Vec::len).sum();
    let mut all: Vec<crate::search::Match> = groups.drain(..).flatten().collect();
    all.sort_by(|a, b| a.path.cmp(&b.path).then(a.line_no.cmp(&b.line_no)));
    let truncated = total > MAX_MATCHES;

    let mut rows = String::new();
    for m in all.iter().take(MAX_MATCHES) {
        if !rows.is_empty() {
            rows.push(',');
        }
        rows.push_str(&format!(
            "{{\"path\":\"{}\",\"line\":{},\"text\":\"{}\"}}",
            json_escape(&m.path.display().to_string()),
            m.line_no,
            json_escape(&m.text)
        ));
    }
    let body = format!(
        "{{\"query\":\"{}\",\"ignore_case\":{},\"count\":{},\"truncated\":{},\"matches\":[{}]}}",
        json_escape(q),
        ignore_case,
        total,
        truncated,
        rows
    );
    (200, "application/json", body)
}

fn dupes_json(
    params: &HashMap<String, String>,
    root: &std::path::Path,
) -> (u16, &'static str, String) {
    let path = resolve(params, root);
    match crate::dupes::find(&path, None, thread_count(None)) {
        Ok(report) => {
            let mut groups = String::new();
            let mut wasted: u64 = 0;
            for g in &report.groups {
                wasted += g.wasted();
                if !groups.is_empty() {
                    groups.push(',');
                }
                let paths: Vec<String> = g
                    .paths
                    .iter()
                    .map(|p| format!("\"{}\"", json_escape(&p.display().to_string())))
                    .collect();
                groups.push_str(&format!(
                    "{{\"hash\":\"{:016x}\",\"size\":{},\"size_human\":\"{}\",\"copies\":{},\"wasted\":{},\"paths\":[{}]}}",
                    g.hash,
                    g.size,
                    g.size.human(),
                    g.paths.len(),
                    g.wasted(),
                    paths.join(",")
                ));
            }
            let body = format!(
                "{{\"path\":\"{}\",\"scanned\":{},\"groups\":{},\"reclaimable\":{},\"reclaimable_human\":\"{}\",\"dupes\":[{}]}}",
                json_escape(&path.display().to_string()),
                report.scanned,
                report.groups.len(),
                wasted,
                wasted.human(),
                groups
            );
            (200, "application/json", body)
        }
        Err(e) => error_json(400, &e.to_string()),
    }
}

fn parse_query(qs: &str) -> HashMap<String, String> {
    let mut out = HashMap::new();
    for pair in qs.split('&').filter(|s| !s.is_empty()) {
        let (k, v) = match pair.split_once('=') {
            Some((k, v)) => (k, v),
            None => (pair, ""),
        };
        out.insert(percent_decode(k), percent_decode(v));
    }
    out
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                match u8::from_str_radix(hex, 16) {
                    Ok(b) => {
                        out.push(b);
                        i += 3;
                    }
                    Err(_) => {
                        out.push(bytes[i]);
                        i += 1;
                    }
                }
            }
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn dashboard(root: &std::path::Path) -> String {
    PAGE.replace(
        "__DEFAULT_PATH__",
        &html_escape(&root.display().to_string()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn state() -> AppState {
        AppState::new(PathBuf::from("."))
    }

    fn extract_sid(body: &str) -> String {
        let start = body.find("\"sid\":\"").expect("sid in body") + 7;
        let end = body[start..].find('"').expect("closing quote") + start;
        body[start..end].to_string()
    }

    #[test]
    fn query_parsing_decodes() {
        let p = parse_query("q=hello%20world&path=%2Ftmp%2Fx&ignore_case=true");
        assert_eq!(p.get("q").map(|s| s.as_str()), Some("hello world"));
        assert_eq!(p.get("path").map(|s| s.as_str()), Some("/tmp/x"));
        assert_eq!(p.get("ignore_case").map(|s| s.as_str()), Some("true"));
    }

    #[test]
    fn health_route_is_ok() {
        let (status, _, body) = route("GET", "/api/health", &state());
        assert_eq!(status, 200);
        assert!(body.contains("\"ok\""));
    }

    #[test]
    fn search_route_requires_q() {
        let (status, _, _) = route("GET", "/api/search", &state());
        assert_eq!(status, 400);
    }

    #[test]
    fn snake_game_flow_over_routes() {
        let st = state();
        let (status, _, body) = route("GET", "/api/game/snake/new", &st);
        assert_eq!(status, 200);
        assert!(body.contains("\"snake\":"));
        let sid = extract_sid(&body);

        let (status, _, body) = route(
            "GET",
            &format!("/api/game/snake/move?sid={sid}&dir=down"),
            &st,
        );
        assert_eq!(status, 200);
        assert!(body.contains("\"dir\":\"down\""), "body: {body}");

        let (status, _, _) = route("GET", "/api/game/snake/state?sid=nope", &st);
        assert_eq!(status, 404);
    }

    #[test]
    fn guess_game_flow_over_routes() {
        let st = state();
        let (_, _, body) = route("GET", "/api/game/guess/new", &st);
        let sid = extract_sid(&body);
        assert!(body.contains("\"max\":100"));
        let (status, _, body) = route("GET", &format!("/api/game/guess?sid={sid}&value=50"), &st);
        assert_eq!(status, 200);
        assert!(body.contains("\"attempts\":1"), "body: {body}");
    }

    #[test]
    fn reaction_game_flow_over_routes() {
        let st = state();
        let (_, _, body) = route("GET", "/api/game/reaction/new", &st);
        let sid = extract_sid(&body);
        let (status, _, body) = route("GET", &format!("/api/game/reaction/status?sid={sid}"), &st);
        assert_eq!(status, 200);
        assert!(body.contains("\"waiting\""), "body: {body}");
    }

    #[test]
    fn dashboard_serves_all_tabs() {
        let (_, ct, body) = route("GET", "/", &state());
        assert!(ct.starts_with("text/html"));
        for needle in [
            "What is Rust?",
            "Why Rust?",
            "Play Rust Games",
            "Live Lab",
            "Official Docs",
            "crabHero",
        ] {
            assert!(body.contains(needle), "missing {needle}");
        }
    }
}
