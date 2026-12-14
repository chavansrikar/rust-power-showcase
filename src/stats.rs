//! Codebase statistics: totals plus a per-extension breakdown.
//! Aggregation is iterator chains (`fold`, `sort_by`) — zero-cost
//! abstractions that compile down to tight loops with bounds checks
//! elided where the compiler can prove them safe.
//!
//! The computation lives in `collect()` so both the CLI (`run`) and the
//! web UI (`serve`) share exactly one implementation.

use crate::cli::PathArgs;
use crate::error::Result;
use crate::util::{format_duration, parallel_map, HumanSize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

#[derive(Debug, Default)]
struct FileStat {
    bytes: u64,
    lines: u64,
    words: u64,
    ext: String,
}

#[derive(Debug, Default)]
struct ExtStat {
    files: u64,
    lines: u64,
    bytes: u64,
}

pub struct ExtRow {
    pub ext: String,
    pub files: u64,
    pub lines: u64,
    pub bytes: u64,
}

pub struct StatsReport {
    pub files: usize,
    pub lines: u64,
    pub words: u64,
    pub bytes: u64,
    pub elapsed: Duration,
    pub by_ext: Vec<ExtRow>,
    pub largest: Vec<(PathBuf, u64)>,
}

fn stat_file(path: &Path) -> FileStat {
    let bytes = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let Ok(raw) = std::fs::read(path) else {
        return FileStat {
            bytes,
            ..Default::default()
        };
    };
    let text = String::from_utf8_lossy(&raw);
    FileStat {
        bytes,
        lines: text.lines().count() as u64,
        words: text.split_whitespace().count() as u64,
        ext: path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("(none)")
            .to_lowercase(),
    }
}

/// Collect statistics for every file under `path` (optionally filtered
/// by extension) using `threads` workers.
pub fn collect(path: &Path, extension: Option<&str>, threads: usize) -> Result<StatsReport> {
    let files = crate::walker::collect_files(path, extension)?;
    let started = Instant::now();
    let stats: Vec<FileStat> = parallel_map(&files, threads, |p| stat_file(p));
    let elapsed = started.elapsed();

    let mut by_ext_map: BTreeMap<String, ExtStat> = BTreeMap::new();
    for s in &stats {
        let e = by_ext_map.entry(s.ext.clone()).or_default();
        e.files += 1;
        e.lines += s.lines;
        e.bytes += s.bytes;
    }
    let mut by_ext: Vec<ExtRow> = by_ext_map
        .into_iter()
        .map(|(ext, s)| ExtRow {
            ext,
            files: s.files,
            lines: s.lines,
            bytes: s.bytes,
        })
        .collect();
    by_ext.sort_by(|a, b| b.lines.cmp(&a.lines).then(a.ext.cmp(&b.ext)));

    let mut largest: Vec<(PathBuf, u64)> = files
        .iter()
        .zip(stats.iter())
        .map(|(p, s)| (p.clone(), s.bytes))
        .collect();
    largest.sort_by_key(|(_, bytes)| std::cmp::Reverse(*bytes));

    Ok(StatsReport {
        files: files.len(),
        lines: stats.iter().map(|s| s.lines).sum(),
        words: stats.iter().map(|s| s.words).sum(),
        bytes: stats.iter().map(|s| s.bytes).sum(),
        elapsed,
        by_ext,
        largest,
    })
}

pub fn run(args: PathArgs) -> Result<i32> {
    let threads = crate::util::thread_count(args.threads);
    let report = collect(&args.path, args.extension.as_deref(), threads)?;

    println!("RustRush stats — {}", args.path.display());
    println!(
        "  Files      : {} in {}",
        report.files,
        format_duration(report.elapsed)
    );
    println!("  Lines      : {}", report.lines);
    println!("  Words      : {}", report.words);
    println!("  Total size : {}", report.bytes.human());
    println!();
    println!("By extension (sorted by lines):");
    println!(
        "  {:<10} {:>8} {:>10} {:>12}",
        "EXT", "FILES", "LINES", "SIZE"
    );
    for row in &report.by_ext {
        println!(
            "  {:<10} {:>8} {:>10} {:>12}",
            row.ext,
            row.files,
            row.lines,
            row.bytes.human()
        );
    }
    if !report.largest.is_empty() {
        println!();
        println!("Largest files:");
        for (path, bytes) in report.largest.iter().take(5) {
            println!("  {:>12}  {}", bytes.human(), path.display());
        }
    }
    Ok(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::test_support;

    #[test]
    fn stat_counts_lines_words_and_ext() {
        let dir = test_support::temp_dir("stats");
        let f = dir.join("a.RS");
        std::fs::write(&f, "one two\nthree\n").unwrap();
        let s = stat_file(&f);
        assert_eq!(s.lines, 2);
        assert_eq!(s.words, 3);
        assert_eq!(s.ext, "rs");
        test_support::cleanup(&dir);
    }

    #[test]
    fn collect_aggregates_a_tree() {
        let dir = test_support::temp_dir("stats-collect");
        std::fs::write(dir.join("a.rs"), "one two\nthree\n").unwrap();
        std::fs::write(dir.join("b.txt"), "x\n").unwrap();
        let r = collect(&dir, None, 2).unwrap();
        assert_eq!(r.files, 2);
        assert_eq!(r.lines, 3);
        assert_eq!(r.words, 4);
        assert_eq!(r.by_ext.len(), 2);
        test_support::cleanup(&dir);
    }
}
