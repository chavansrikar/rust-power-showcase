//! Parallel text search. Each worker thread owns the files it touches;
//! the shared data (file list, pattern) is only ever borrowed thanks to
//! scoped threads, so the compiler — not discipline — prevents races.

use crate::cli::SearchArgs;
use crate::error::Result;
use crate::util::{format_duration, parallel_map, thread_count};
use std::collections::BTreeMap;
use std::io::IsTerminal;
use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::time::Instant;

#[derive(Debug, Clone, PartialEq)]
pub struct Match {
    pub path: PathBuf,
    pub line_no: usize,
    pub text: String,
}

/// Search one file. Binary-looking files (NUL byte near the start) are
/// skipped. Unreadable files yield no matches — the walker already
/// reported any directory-level problems.
pub fn search_file(path: &Path, pattern: &str, ignore_case: bool) -> Vec<Match> {
    let Ok(bytes) = std::fs::read(path) else {
        return Vec::new();
    };
    if bytes.iter().take(8192).any(|&b| b == 0) {
        return Vec::new();
    }
    let needle: String = if ignore_case {
        pattern.to_lowercase()
    } else {
        pattern.to_string()
    };
    let text = String::from_utf8_lossy(&bytes);
    text.lines()
        .enumerate()
        .filter(|(_n, line)| {
            if ignore_case {
                line.to_lowercase().contains(&needle)
            } else {
                line.contains(&needle)
            }
        })
        .map(|(i, line)| Match {
            path: path.to_path_buf(),
            line_no: i + 1,
            text: line.to_string(),
        })
        .collect()
}

/// Count-only variant used by the benchmark (no strings materialized).
pub fn count_in_file(path: &Path, pattern: &str, ignore_case: bool) -> usize {
    let Ok(bytes) = std::fs::read(path) else {
        return 0;
    };
    if bytes.iter().take(8192).any(|&b| b == 0) {
        return 0;
    }
    let needle: String = if ignore_case {
        pattern.to_lowercase()
    } else {
        pattern.to_string()
    };
    let text = String::from_utf8_lossy(&bytes);
    text.lines()
        .filter(|line| {
            if ignore_case {
                line.to_lowercase().contains(&needle)
            } else {
                line.contains(&needle)
            }
        })
        .count()
}

pub fn run(args: SearchArgs) -> Result<i32> {
    let files = crate::walker::collect_files(&args.path, args.extension.as_deref())?;
    let threads = thread_count(args.threads);
    let started = Instant::now();

    let mut results: Vec<Vec<Match>> = parallel_map(&files, threads, |p| {
        search_file(p, &args.pattern, args.ignore_case)
    });
    let elapsed = started.elapsed();

    let total: usize = results.iter().map(Vec::len).sum();
    let stdout = std::io::stdout();
    let mut out = stdout.lock();

    if args.count_only {
        let mut per_file: BTreeMap<PathBuf, usize> = BTreeMap::new();
        for (file, ms) in files.iter().zip(results.iter()) {
            if !ms.is_empty() {
                per_file.insert(file.clone(), ms.len());
            }
        }
        for (file, n) in &per_file {
            let _ = writeln!(out, "{}:{}", file.display(), n);
        }
        eprintln!(
            "{} match(es) in {} file(s) searched — {} in {}, {} thread(s)",
            total,
            per_file.len(),
            files.len(),
            format_duration(elapsed),
            threads
        );
    } else {
        // Deterministic output regardless of which worker finished first.
        let mut all: Vec<Match> = results.drain(..).flatten().collect();
        all.sort_by(|a, b| a.path.cmp(&b.path).then(a.line_no.cmp(&b.line_no)));
        let tty = std::io::stdout().is_terminal();
        for m in &all {
            let text = if tty {
                highlight(&m.text, &args.pattern, args.ignore_case)
            } else {
                m.text.clone()
            };
            let _ = writeln!(out, "{}:{}:{}", m.path.display(), m.line_no, text);
        }
        eprintln!(
            "{} match(es) — {} file(s) searched in {}, {} thread(s)",
            total,
            files.len(),
            format_duration(elapsed),
            threads
        );
    }

    Ok(if total > 0 { 0 } else { 1 })
}

/// Bold-red ANSI highlight of every occurrence (terminal output only).
fn highlight(line: &str, pattern: &str, ignore_case: bool) -> String {
    if pattern.is_empty() {
        return line.to_string();
    }
    let hay: String = if ignore_case {
        line.to_lowercase()
    } else {
        line.to_string()
    };
    let needle: String = if ignore_case {
        pattern.to_lowercase()
    } else {
        pattern.to_string()
    };
    let mut out = String::with_capacity(line.len() + 16);
    let mut rest = line;
    let mut hay_rest = hay.as_str();
    while let Some(pos) = hay_rest.find(&needle) {
        let (before, after_hay) = rest.split_at(pos);
        let (hit, after) = after_hay.split_at(pattern.len());
        out.push_str(before);
        out.push_str("\x1b[1;31m");
        out.push_str(hit);
        out.push_str("\x1b[0m");
        rest = after;
        hay_rest = &after_hay[pattern.len()..];
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::test_support;

    #[test]
    fn finds_matches_with_line_numbers() {
        let dir = test_support::temp_dir("search");
        let f = dir.join("a.txt");
        std::fs::write(&f, "hello world\nsay HELLO again\nbye\n").unwrap();
        assert_eq!(search_file(&f, "hello", false).len(), 1);
        let hits = search_file(&f, "hello", true);
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[1].line_no, 2);
        assert_eq!(count_in_file(&f, "hello", true), 2);
        test_support::cleanup(&dir);
    }

    #[test]
    fn highlight_wraps_hit_in_ansi() {
        let s = highlight("say hello there", "hello", false);
        assert!(s.contains("\x1b[1;31mhello\x1b[0m"), "got: {s:?}");
    }
}
