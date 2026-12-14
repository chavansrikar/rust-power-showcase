//! Integration tests: run the real binary as a subprocess — the same
//! way a user would — and assert on stdout, stderr, and exit codes.

use std::path::PathBuf;
use std::process::{Command, Output};
use std::sync::atomic::{AtomicUsize, Ordering};

static COUNTER: AtomicUsize = AtomicUsize::new(0);

fn temp_dir(tag: &str) -> PathBuf {
    let n = COUNTER.fetch_add(1, Ordering::SeqCst);
    let dir = std::env::temp_dir().join(format!("rustrush-it-{tag}-{}-{n}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn rustrush(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_rustrush"))
        .args(args)
        .output()
        .expect("run rustrush binary")
}

fn stdout(out: &Output) -> String {
    String::from_utf8_lossy(&out.stdout).into_owned()
}

/// a.rs (2 lines), sub/b.txt (1 line), copy.txt == a.rs content pattern
fn sample_corpus(tag: &str) -> PathBuf {
    let dir = temp_dir(tag);
    std::fs::write(
        dir.join("a.rs"),
        "fn main() { println!(\"NEEDLE\"); }\n// nothing here\n",
    )
    .unwrap();
    std::fs::create_dir_all(dir.join("sub")).unwrap();
    std::fs::write(dir.join("sub/b.txt"), "another needle line\n").unwrap();
    dir
}

#[test]
fn search_finds_matches_and_exits_zero() {
    let dir = sample_corpus("find");
    let out = rustrush(&["search", "NEEDLE", dir.to_str().unwrap()]);
    assert!(
        out.status.success(),
        "stderr: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    let text = stdout(&out);
    assert!(text.contains("a.rs:1:"), "output: {text}");
    assert!(text.contains("println!"), "output: {text}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn search_no_match_exits_one() {
    let dir = sample_corpus("nomatch");
    let out = rustrush(&["search", "ZZZ_NOT_PRESENT", dir.to_str().unwrap()]);
    assert_eq!(out.status.code(), Some(1));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn search_ignore_case_and_count_mode() {
    let dir = sample_corpus("count");
    let s = dir.to_str().unwrap();
    let out = rustrush(&["search", "needle", s, "-i"]);
    assert!(out.status.success());
    assert_eq!(
        stdout(&out).matches("needle line").count() + stdout(&out).matches("NEEDLE").count(),
        2
    );

    let out = rustrush(&["search", "needle", s, "-i", "--count"]);
    assert!(out.status.success());
    let text = stdout(&out);
    assert!(text.contains("a.rs:1"), "count output: {text}");
    assert!(text.contains("b.txt:1"), "count output: {text}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn search_ext_filter() {
    let dir = sample_corpus("ext");
    let out = rustrush(&[
        "search",
        "needle",
        dir.to_str().unwrap(),
        "-i",
        "--ext",
        "txt",
    ]);
    let text = stdout(&out);
    assert!(text.contains("b.txt"), "output: {text}");
    assert!(!text.contains("a.rs"), "output: {text}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn stats_reports_files_lines_and_extensions() {
    let dir = sample_corpus("stats");
    let out = rustrush(&["stats", dir.to_str().unwrap()]);
    assert!(out.status.success());
    let text = stdout(&out);
    assert!(text.contains("Files"), "output: {text}");
    assert!(text.contains("rs"), "output: {text}");
    assert!(text.contains("txt"), "output: {text}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn dupes_detects_identical_files() {
    let dir = temp_dir("dupes");
    std::fs::write(dir.join("one.bin"), b"identical payload").unwrap();
    std::fs::write(dir.join("two.bin"), b"identical payload").unwrap();
    std::fs::write(dir.join("three.bin"), b"different!!").unwrap();
    let out = rustrush(&["dupes", dir.to_str().unwrap()]);
    assert!(out.status.success());
    let text = stdout(&out);
    assert!(text.contains("one.bin"), "output: {text}");
    assert!(text.contains("two.bin"), "output: {text}");
    assert!(text.contains("reclaimable"), "output: {text}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn bench_tiny_corpus_succeeds() {
    let out = rustrush(&["bench", "--files", "10", "--lines", "100", "--threads", "2"]);
    assert!(
        out.status.success(),
        "stderr: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    let text = stdout(&out);
    assert!(text.contains("THREADS"), "output: {text}");
    assert!(text.contains("SPEEDUP"), "output: {text}");
}

#[test]
fn serve_answers_http_health_and_dashboard() {
    use std::io::{Read, Write};
    use std::net::TcpStream;

    let dir = sample_corpus("serve");
    let mut child = Command::new(env!("CARGO_BIN_EXE_rustrush"))
        .args(["serve", "--port", "18765", "--path", dir.to_str().unwrap()])
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .expect("spawn rustrush serve");

    let request = |target: &str| -> String {
        let mut s = TcpStream::connect(("127.0.0.1", 18765)).expect("connect to serve");
        s.set_read_timeout(Some(std::time::Duration::from_secs(5)))
            .ok();
        write!(s, "GET {target} HTTP/1.1\r\nHost: localhost\r\n\r\n").unwrap();
        let mut buf = String::new();
        s.read_to_string(&mut buf).unwrap();
        buf
    };

    // Wait until the listener accepts, then assert on the responses.
    let mut health = String::new();
    for _ in 0..50 {
        if TcpStream::connect(("127.0.0.1", 18765)).is_ok() {
            health = request("/api/health");
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
    let dashboard = request("/");
    let stats = request("/api/stats?path=src");
    child.kill().ok();
    child.wait().ok();

    assert!(health.contains("200"), "health response: {health}");
    assert!(health.contains("\"ok\""), "health response: {health}");
    assert!(
        dashboard.contains("Discover the Power of Rust"),
        "dashboard: {dashboard}"
    );
    assert!(stats.contains("files"), "stats response: {stats}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn usage_errors_exit_two() {
    let out = rustrush(&["search"]);
    assert_eq!(out.status.code(), Some(2));
    let out = rustrush(&["frobnicate"]);
    assert_eq!(out.status.code(), Some(2));
    let out = rustrush(&["--help"]);
    assert!(out.status.success());
    assert!(stdout(&out).contains("USAGE"));
}
