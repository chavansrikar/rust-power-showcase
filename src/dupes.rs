//! Duplicate finder. Strategy: bucket files by size first (cheap
//! metadata), then hash only same-size candidates — most files are
//! eliminated without ever being read. Grouping is `HashMap` work,
//! ownership makes the two-phase pipeline easy to reason about.
//!
//! `find()` is the shared core used by both the CLI and the web UI.

use crate::cli::PathArgs;
use crate::error::Result;
use crate::util::{fnv1a64, parallel_map, thread_count, HumanSize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{Duration, Instant};

pub struct DupeGroup {
    pub hash: u64,
    pub size: u64,
    pub paths: Vec<PathBuf>,
}

pub struct DupeReport {
    pub groups: Vec<DupeGroup>,
    pub scanned: usize,
    pub elapsed: Duration,
}

impl DupeGroup {
    pub fn wasted(&self) -> u64 {
        self.size * (self.paths.len() as u64 - 1)
    }
}

pub fn find(path: &std::path::Path, extension: Option<&str>, threads: usize) -> Result<DupeReport> {
    let files = crate::walker::collect_files(path, extension)?;
    let started = Instant::now();

    // Phase 1: group by size (metadata only, no file reads).
    let sizes: Vec<(PathBuf, u64)> = parallel_map(&files, threads, |p| {
        let size = std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
        (p.clone(), size)
    });
    let mut by_size: HashMap<u64, Vec<PathBuf>> = HashMap::new();
    for (path, size) in sizes {
        if size > 0 {
            by_size.entry(size).or_default().push(path);
        }
    }
    let candidates: Vec<(PathBuf, u64)> = by_size
        .into_iter()
        .filter(|(_, paths)| paths.len() > 1)
        .flat_map(|(size, paths)| paths.into_iter().map(move |p| (p, size)))
        .collect();

    // Phase 2: hash the candidates (still parallel), group by (size, hash).
    let hashed: Vec<(PathBuf, u64, u64)> = parallel_map(&candidates, threads, |item| {
        let (path, size) = item;
        let hash = std::fs::read(path).map(|b| fnv1a64(&b)).unwrap_or(0);
        (path.clone(), *size, hash)
    });

    let mut groups: HashMap<(u64, u64), Vec<PathBuf>> = HashMap::new();
    for (path, size, hash) in hashed {
        groups.entry((size, hash)).or_default().push(path);
    }
    let mut dupes: Vec<DupeGroup> = groups
        .into_iter()
        .filter(|(_, paths)| paths.len() > 1)
        .map(|((size, hash), mut paths)| {
            paths.sort();
            DupeGroup { hash, size, paths }
        })
        .collect();
    // Worst waste first.
    dupes.sort_by_key(|g| std::cmp::Reverse(g.wasted()));

    let scanned = files.len();
    Ok(DupeReport {
        groups: dupes,
        scanned,
        elapsed: started.elapsed(),
    })
}

pub fn run(args: PathArgs) -> Result<i32> {
    let threads = thread_count(args.threads);
    let report = find(&args.path, args.extension.as_deref(), threads)?;
    let dupes = &report.groups;

    if dupes.is_empty() {
        println!(
            "No duplicates found among {} file(s) ({}).",
            report.scanned,
            crate::util::format_duration(report.elapsed)
        );
        return Ok(1);
    }

    let mut wasted: u64 = 0;
    for g in dupes {
        let copies = g.paths.len() as u64;
        wasted += g.wasted();
        println!(
            "size {}  hash {:016x}  {} copies  wasted {}",
            g.size.human(),
            g.hash,
            copies,
            g.wasted().human()
        );
        for p in &g.paths {
            println!("    {}", p.display());
        }
    }
    println!(
        "{} duplicate group(s), {} reclaimable — {} scanned in {}",
        dupes.len(),
        wasted.human(),
        report.scanned,
        crate::util::format_duration(report.elapsed)
    );
    Ok(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::test_support;

    #[test]
    fn finds_identical_content_by_hash() {
        let dir = test_support::temp_dir("dupes");
        std::fs::write(dir.join("a.bin"), b"same bytes").unwrap();
        std::fs::write(dir.join("b.bin"), b"same bytes").unwrap();
        std::fs::write(dir.join("c.bin"), b"other data!").unwrap();

        let files = crate::walker::collect_files(&dir, None).unwrap();
        let hashed: Vec<(u64, u64)> = parallel_map(&files, 2, |p| {
            let b = std::fs::read(p).unwrap();
            (b.len() as u64, fnv1a64(&b))
        });
        let mut counts: HashMap<(u64, u64), usize> = HashMap::new();
        for k in hashed {
            *counts.entry(k).or_default() += 1;
        }
        assert!(counts.values().any(|&n| n == 2));
        test_support::cleanup(&dir);
    }

    #[test]
    fn find_returns_one_group_for_two_copies() {
        let dir = test_support::temp_dir("dupes-find");
        std::fs::write(dir.join("a.bin"), b"same bytes").unwrap();
        std::fs::write(dir.join("b.bin"), b"same bytes").unwrap();
        std::fs::write(dir.join("c.bin"), b"different!!").unwrap();
        let report = find(&dir, None, 2).unwrap();
        assert_eq!(report.scanned, 3);
        assert_eq!(report.groups.len(), 1);
        assert_eq!(report.groups[0].paths.len(), 2);
        assert_eq!(report.groups[0].wasted(), 10);
        test_support::cleanup(&dir);
    }
}
