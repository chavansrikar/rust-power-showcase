//! Recursive directory walking with the standard library only.
//! Hidden directories (`.git`, `.cache`, …) are skipped, results are
//! sorted for deterministic output, and an unreadable sub-directory is
//! a warning rather than a fatal error.

use crate::error::Result;
use std::path::{Path, PathBuf};

pub fn collect_files(root: &Path, extension: Option<&str>) -> Result<Vec<PathBuf>> {
    let ext = extension.map(|e| e.trim_start_matches('.').to_lowercase());
    let matches = |p: &Path| match &ext {
        None => true,
        Some(wanted) => p
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case(wanted))
            .unwrap_or(false),
    };

    let mut files = Vec::new();
    if root.is_file() {
        if matches(root) {
            files.push(root.to_path_buf());
        }
        return Ok(files);
    }

    // Iterative DFS with an explicit stack — no recursion-depth limit.
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let entries = match std::fs::read_dir(&dir) {
            Ok(rd) => rd,
            Err(e) if dir == root => return Err(crate::error::RushError::io(dir, e)),
            Err(e) => {
                eprintln!("rustrush: warning: cannot read {}: {e}", dir.display());
                continue;
            }
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if file_type.is_dir() {
                let hidden = entry
                    .file_name()
                    .to_str()
                    .map(|n| n.starts_with('.'))
                    .unwrap_or(false);
                if !hidden {
                    stack.push(path);
                }
            } else if matches(&path) {
                files.push(path);
            }
        }
    }
    files.sort();
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::test_support;

    #[test]
    fn collects_recursively_skips_hidden_and_filters_ext() {
        let dir = test_support::temp_dir("walker");
        std::fs::write(dir.join("a.rs"), "").unwrap();
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::write(dir.join("sub/b.txt"), "").unwrap();
        std::fs::create_dir_all(dir.join(".git")).unwrap();
        std::fs::write(dir.join(".git/c.rs"), "").unwrap();

        let all = collect_files(&dir, None).unwrap();
        assert_eq!(all.len(), 2);

        let rs_only = collect_files(&dir, Some("rs")).unwrap();
        assert_eq!(rs_only.len(), 1);
        assert!(rs_only[0].ends_with("a.rs"));

        test_support::cleanup(&dir);
    }

    #[test]
    fn single_file_and_missing_root() {
        let dir = test_support::temp_dir("walker-file");
        let f = dir.join("one.txt");
        std::fs::write(&f, "").unwrap();
        assert_eq!(collect_files(&f, None).unwrap(), vec![f.clone()]);
        assert!(collect_files(&f, Some("rs")).unwrap().is_empty());
        assert!(collect_files(&dir.join("nope"), None).is_err());
        test_support::cleanup(&dir);
    }
}
