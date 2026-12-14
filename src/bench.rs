//! Self-benchmark: generate a synthetic corpus, then run the *same*
//! parallel search with 1 thread and with all cores. The speedup is
//! Rust's thread-per-core parallelism with zero data-race risk — the
//! borrow checker is the reason this is safe, and threads are why
//! it's fast. No `unsafe`, no locks on the hot path.

use crate::cli::BenchArgs;
use crate::error::Result;
use crate::search::count_in_file;
use crate::util::{format_duration, parallel_map, thread_count, HumanSize};
use std::io::Write as _;
use std::time::Instant;

const NEEDLE: &str = "NEEDLE";

pub fn run(args: BenchArgs) -> Result<i32> {
    let root = std::env::temp_dir().join(format!("rustrush-bench-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(&root)?;

    let gen_start = Instant::now();
    for i in 0..args.files {
        let path = root.join(format!("file_{i:04}.log"));
        let mut w = std::io::BufWriter::new(std::fs::File::create(&path)?);
        for j in 0..args.lines_per_file {
            let marker = if j % 997 == 0 { NEEDLE } else { "........" };
            writeln!(
                w,
                "2026-01-01T00:00:00 file={i:04} line={j:05} the quick brown fox {marker}"
            )?;
        }
    }
    let gen_elapsed = gen_start.elapsed();

    let files = crate::walker::collect_files(&root, Some("log"))?;
    let total_bytes: u64 = files
        .iter()
        .map(|p| std::fs::metadata(p).map(|m| m.len()).unwrap_or(0))
        .sum();
    let cores = thread_count(args.threads);

    println!(
        "RustRush benchmark — corpus: {} files x {} lines = {} lines ({}) in {}",
        args.files,
        args.lines_per_file,
        args.files * args.lines_per_file,
        total_bytes.human(),
        format_duration(gen_elapsed)
    );
    println!(
        "{:<10} {:>12} {:>12} {:>10}",
        "THREADS", "MATCHES", "TIME", "SPEEDUP"
    );

    let mut baseline: Option<f64> = None;
    let mut expected: Option<usize> = None;
    for &threads in &[1usize, cores] {
        let started = Instant::now();
        let counts: Vec<usize> = parallel_map(&files, threads, |p| count_in_file(p, NEEDLE, false));
        let elapsed = started.elapsed();
        let matches: usize = counts.iter().sum();
        match expected {
            None => expected = Some(matches),
            Some(e) if e != matches => {
                let _ = std::fs::remove_dir_all(&root);
                return Err(crate::error::RushError::Usage(format!(
                    "benchmark mismatch: 1-thread found {e}, {threads}-thread found {matches}"
                )));
            }
            _ => {}
        }
        let secs = elapsed.as_secs_f64();
        let speedup = match baseline {
            None => {
                baseline = Some(secs);
                "  —".to_string()
            }
            Some(base) => format!("{:.1}x", base / secs),
        };
        println!(
            "{threads:<10} {matches:>12} {:>12} {speedup:>10}",
            format_duration(elapsed)
        );
    }

    let _ = std::fs::remove_dir_all(&root);
    println!("Corpus cleaned up. Same code, same work — only threads differ.");
    Ok(0)
}
