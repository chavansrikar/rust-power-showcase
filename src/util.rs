//! Shared building blocks: the parallel executor, a hashing function,
//! duration/size formatting, and thread-count resolution.
//!
//! `parallel_map` is the heart of the performance story: a *generic*
//! function over any item type and any closure, fanned out across
//! **scoped threads** (`std::thread::scope`). Scoped threads may borrow
//! local data (the file list, the pattern…) because the scope guarantees
//! every thread finishes before the borrow ends — the compiler verifies
//! this, so there are no data races and no `unsafe` blocks anywhere.

use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

/// Run `f` over every item on up to `threads` workers.
///
/// Work is handed out dynamically through an atomic counter, so fast
/// workers steal the next item while slow ones finish theirs — no task
/// can become a straggler the way fixed-size chunking allows.
pub fn parallel_map<T, F, R>(items: &[T], threads: usize, f: F) -> Vec<R>
where
    T: Sync,
    F: Fn(&T) -> R + Sync + Send,
    R: Send,
{
    if items.is_empty() || threads == 0 {
        return Vec::new();
    }
    let worker_count = threads.min(items.len());
    let next = AtomicUsize::new(0);

    std::thread::scope(|scope| {
        let mut handles = Vec::with_capacity(worker_count);
        let f = &f; // shared borrow: scoped threads outlive nothing they borrow
        for _ in 0..worker_count {
            let next = &next;
            handles.push(scope.spawn(move || {
                let mut local = Vec::new();
                loop {
                    let idx = next.fetch_add(1, Ordering::Relaxed);
                    if idx >= items.len() {
                        break;
                    }
                    local.push(f(&items[idx]));
                }
                local
            }));
        }
        let mut out = Vec::with_capacity(items.len());
        for handle in handles {
            out.extend(handle.join().expect("worker thread panicked"));
        }
        out
    })
}

/// Number of worker threads: explicit flag wins, else CPU cores.
pub fn thread_count(requested: Option<usize>) -> usize {
    match requested {
        Some(n) => n.max(1),
        None => std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4),
    }
}

/// FNV-1a 64-bit hash — tiny, fast, and dependency-free. Used to spot
/// duplicate files without reading whole files into memory at once.
pub fn fnv1a64(bytes: &[u8]) -> u64 {
    const OFFSET_BASIS: u64 = 0xcbf2_9ce4_8422_2325;
    const PRIME: u64 = 0x0000_0100_0000_01b3;
    bytes.iter().fold(OFFSET_BASIS, |hash, &byte| {
        (hash ^ u64::from(byte)).wrapping_mul(PRIME)
    })
}

/// Human-friendly byte sizes, via a trait impl — call `.human()` on any `u64`.
pub trait HumanSize {
    fn human(&self) -> String;
}

impl HumanSize for u64 {
    fn human(&self) -> String {
        const UNITS: [&str; 4] = ["B", "KiB", "MiB", "GiB"];
        let mut value = *self as f64;
        let mut unit = 0;
        while value >= 1024.0 && unit < UNITS.len() - 1 {
            value /= 1024.0;
            unit += 1;
        }
        if unit == 0 {
            format!("{} {}", self, UNITS[unit])
        } else {
            format!("{value:.2} {}", UNITS[unit])
        }
    }
}

pub fn format_duration(d: Duration) -> String {
    let ms = d.as_secs_f64() * 1000.0;
    if ms >= 1000.0 {
        format!("{:.2}s", d.as_secs_f64())
    } else {
        format!("{ms:.1}ms")
    }
}

/// Escape a string for embedding inside a JSON string literal (the
/// quotes themselves are added by the caller).
pub fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                out.push_str(&format!("\\u{:04x}", c as u32));
            }
            c => out.push(c),
        }
    }
    out
}

#[cfg(test)]
pub mod test_support {
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static COUNTER: AtomicUsize = AtomicUsize::new(0);

    /// A unique temp directory per test (tests run in parallel threads).
    pub fn temp_dir(tag: &str) -> PathBuf {
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir =
            std::env::temp_dir().join(format!("rustrush-test-{tag}-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create temp test dir");
        dir
    }

    pub fn cleanup(dir: &PathBuf) {
        let _ = std::fs::remove_dir_all(dir);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn human_sizes() {
        assert_eq!(0u64.human(), "0 B");
        assert_eq!(1023u64.human(), "1023 B");
        assert_eq!(1024u64.human(), "1.00 KiB");
        assert_eq!(1_048_576u64.human(), "1.00 MiB");
    }

    #[test]
    fn fnv_hash_known_values() {
        assert_eq!(fnv1a64(b""), 0xcbf2_9ce4_8422_2325);
        assert_eq!(fnv1a64(b"a"), 0xaf63_dc4c_8601_ec8c);
        assert_ne!(fnv1a64(b"hello"), fnv1a64(b"hallo"));
    }

    #[test]
    fn parallel_map_covers_every_item_once() {
        let items: Vec<i32> = (0..100).collect();
        let mut out = parallel_map(&items, 4, |x| x * 2);
        out.sort_unstable();
        let expected: Vec<i32> = (0..100).map(|x| x * 2).collect();
        assert_eq!(out, expected);
    }

    #[test]
    fn parallel_map_handles_empty_input() {
        let items: Vec<i32> = Vec::new();
        assert!(parallel_map(&items, 4, |x| *x).is_empty());
    }

    #[test]
    fn json_escape_handles_quotes_and_controls() {
        assert_eq!(json_escape("a\"b\\c\nd"), "a\\\"b\\\\c\\nd");
        assert_eq!(json_escape("plain"), "plain");
    }
}
