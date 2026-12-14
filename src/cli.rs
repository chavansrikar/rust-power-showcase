//! Command-line parsing, hand-rolled on purpose (zero dependencies).
//!
//! The parsed result is a `Command` **enum**, and `main` dispatches with
//! an exhaustive `match` — the compiler proves every subcommand is
//! handled; adding a new one without handling it is a compile error.

use crate::error::{Result, RushError};
use std::path::PathBuf;

#[derive(Debug, PartialEq)]
pub enum Command {
    Help,
    Search(SearchArgs),
    Stats(PathArgs),
    Dupes(PathArgs),
    Bench(BenchArgs),
    Serve(ServeArgs),
}

#[derive(Debug, PartialEq)]
pub struct SearchArgs {
    pub pattern: String,
    pub path: PathBuf,
    pub ignore_case: bool,
    pub count_only: bool,
    pub extension: Option<String>,
    pub threads: Option<usize>,
}

#[derive(Debug, PartialEq)]
pub struct PathArgs {
    pub path: PathBuf,
    pub extension: Option<String>,
    pub threads: Option<usize>,
}

#[derive(Debug, PartialEq)]
pub struct BenchArgs {
    pub files: usize,
    pub lines_per_file: usize,
    pub threads: Option<usize>,
}

#[derive(Debug, PartialEq)]
pub struct ServeArgs {
    pub host: String,
    pub port: u16,
    pub path: PathBuf,
}

pub const HELP: &str = "\
RustRush 1.0.0 — parallel code search & codebase analyzer (pure Rust, std-only)

USAGE:
    rustrush <COMMAND> [OPTIONS]

COMMANDS:
    search <PATTERN> [PATH]   Search files in parallel (like a tiny ripgrep)
    stats  [PATH]             Files / lines / words / size, by extension
    dupes  [PATH]             Find duplicate files by size + content hash
    bench                     Benchmark 1 thread vs all cores on a synthetic corpus
    serve                     Start the web UI (default http://127.0.0.1:8080)
    help                      Show this help

OPTIONS:
    -i, --ignore-case         Case-insensitive search (search only)
    --count                   Print per-file match counts only (search only)
    --ext <EXT>               Only files with this extension, e.g. --ext rs
    --threads <N>             Worker threads (default: number of CPU cores)
    --files <N>               Corpus size for bench (default: 200)
    --lines <N>               Lines per file for bench (default: 2000)
    --host <ADDR>             Bind address for serve (default: 127.0.0.1)
    --port <N>                Port for serve (default: 8080)
    -h, --help                Show this help

EXAMPLES:
    rustrush search \"TODO\" src -i --ext rs
    rustrush stats .
    rustrush dupes ~/Documents
    rustrush bench --threads 8
    rustrush serve --port 8080 --path .

EXIT CODES: 0 = success / matches found, 1 = no matches or I/O error, 2 = usage error";

pub fn parse(args: &[String]) -> Result<Command> {
    let Some((cmd, rest)) = args.split_first() else {
        return Ok(Command::Help);
    };
    match cmd.as_str() {
        "help" | "-h" | "--help" => Ok(Command::Help),
        "search" => parse_search(rest),
        "stats" => Ok(Command::Stats(parse_path_args(rest, "stats")?)),
        "dupes" => Ok(Command::Dupes(parse_path_args(rest, "dupes")?)),
        "bench" => parse_bench(rest),
        "serve" => parse_serve(rest),
        other => Err(RushError::Usage(format!(
            "unknown command '{other}'. Run 'rustrush help'."
        ))),
    }
}

fn parse_search(args: &[String]) -> Result<Command> {
    let mut cmd = SearchArgs {
        pattern: String::new(),
        path: PathBuf::from("."),
        ignore_case: false,
        count_only: false,
        extension: None,
        threads: None,
    };
    let mut positionals: Vec<&String> = Vec::new();
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "-h" | "--help" => return Ok(Command::Help),
            "-i" | "--ignore-case" => cmd.ignore_case = true,
            "--count" => cmd.count_only = true,
            "--ext" => {
                i += 1;
                cmd.extension = Some(flag_value(args, i, "--ext")?.to_string());
            }
            "--threads" => {
                i += 1;
                cmd.threads = Some(parse_usize("--threads", flag_value(args, i, "--threads")?)?);
            }
            other if other.starts_with("--ext=") => cmd.extension = Some(other[6..].to_string()),
            other if other.starts_with("--threads=") => {
                cmd.threads = Some(parse_usize("--threads", &other[10..])?)
            }
            other if other.starts_with('-') && other.len() > 1 => {
                return Err(RushError::Usage(format!(
                    "unknown flag '{other}' for search"
                )));
            }
            _ => positionals.push(&args[i]),
        }
        i += 1;
    }
    if positionals.is_empty() {
        return Err(RushError::Usage(
            "search needs a PATTERN, e.g. rustrush search TODO src".to_string(),
        ));
    }
    cmd.pattern = positionals[0].clone();
    if let Some(p) = positionals.get(1) {
        cmd.path = PathBuf::from(p);
    }
    Ok(Command::Search(cmd))
}

fn parse_path_args(args: &[String], name: &str) -> Result<PathArgs> {
    let mut out = PathArgs {
        path: PathBuf::from("."),
        extension: None,
        threads: None,
    };
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "-h" | "--help" => return Err(RushError::Usage(HELP.to_string())),
            "--ext" => {
                i += 1;
                out.extension = Some(flag_value(args, i, "--ext")?.to_string());
            }
            "--threads" => {
                i += 1;
                out.threads = Some(parse_usize("--threads", flag_value(args, i, "--threads")?)?);
            }
            other if other.starts_with("--ext=") => out.extension = Some(other[6..].to_string()),
            other if other.starts_with("--threads=") => {
                out.threads = Some(parse_usize("--threads", &other[10..])?)
            }
            other if other.starts_with('-') && other.len() > 1 => {
                return Err(RushError::Usage(format!(
                    "unknown flag '{other}' for {name}"
                )));
            }
            p => out.path = PathBuf::from(p),
        }
        i += 1;
    }
    Ok(out)
}

fn parse_serve(args: &[String]) -> Result<Command> {
    let mut serve = ServeArgs {
        host: "127.0.0.1".to_string(),
        port: 8080,
        path: PathBuf::from("."),
    };
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "-h" | "--help" => return Ok(Command::Help),
            "--host" => {
                i += 1;
                serve.host = flag_value(args, i, "--host")?.to_string();
            }
            "--port" => {
                i += 1;
                serve.port = parse_port(flag_value(args, i, "--port")?)?;
            }
            "--path" => {
                i += 1;
                serve.path = PathBuf::from(flag_value(args, i, "--path")?);
            }
            other if other.starts_with("--host=") => serve.host = other[7..].to_string(),
            other if other.starts_with("--port=") => serve.port = parse_port(&other[7..])?,
            other if other.starts_with("--path=") => serve.path = PathBuf::from(&other[7..]),
            other if other.starts_with('-') && other.len() > 1 => {
                return Err(RushError::Usage(format!(
                    "unknown flag '{other}' for serve"
                )));
            }
            p => serve.path = PathBuf::from(p),
        }
        i += 1;
    }
    Ok(Command::Serve(serve))
}

fn parse_port(value: &str) -> Result<u16> {
    let n = parse_usize("--port", value)?;
    u16::try_from(n).map_err(|_| RushError::InvalidValue {
        flag: "--port".to_string(),
        value: value.to_string(),
        reason: "must be between 1 and 65535".to_string(),
    })
}

fn parse_bench(args: &[String]) -> Result<Command> {
    let mut bench = BenchArgs {
        files: 200,
        lines_per_file: 2000,
        threads: None,
    };
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "-h" | "--help" => return Ok(Command::Help),
            "--files" => {
                i += 1;
                bench.files = parse_usize("--files", flag_value(args, i, "--files")?)?;
            }
            "--lines" => {
                i += 1;
                bench.lines_per_file = parse_usize("--lines", flag_value(args, i, "--lines")?)?;
            }
            "--threads" => {
                i += 1;
                bench.threads = Some(parse_usize("--threads", flag_value(args, i, "--threads")?)?);
            }
            other if other.starts_with("--files=") => {
                bench.files = parse_usize("--files", &other[8..])?
            }
            other if other.starts_with("--lines=") => {
                bench.lines_per_file = parse_usize("--lines", &other[8..])?
            }
            other if other.starts_with("--threads=") => {
                bench.threads = Some(parse_usize("--threads", &other[10..])?)
            }
            other => {
                return Err(RushError::Usage(format!(
                    "unknown argument '{other}' for bench"
                )))
            }
        }
        i += 1;
    }
    if bench.files == 0 || bench.lines_per_file == 0 {
        return Err(RushError::InvalidValue {
            flag: "--files/--lines".to_string(),
            value: format!("{}x{}", bench.files, bench.lines_per_file),
            reason: "both must be at least 1".to_string(),
        });
    }
    Ok(Command::Bench(bench))
}

fn flag_value<'a>(args: &'a [String], idx: usize, flag: &str) -> Result<&'a str> {
    args.get(idx)
        .map(|s| s.as_str())
        .ok_or_else(|| RushError::Usage(format!("flag {flag} needs a value")))
}

fn parse_usize(flag: &str, value: &str) -> Result<usize> {
    value
        .parse::<usize>()
        .ok()
        .filter(|&n| n > 0)
        .ok_or_else(|| RushError::InvalidValue {
            flag: flag.to_string(),
            value: value.to_string(),
            reason: "expected a positive integer".to_string(),
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn no_args_shows_help() {
        assert_eq!(parse(&[]).unwrap(), Command::Help);
        assert_eq!(parse(&args(&["--help"])).unwrap(), Command::Help);
    }

    #[test]
    fn search_defaults_path_to_current_dir() {
        assert_eq!(
            parse(&args(&["search", "TODO"])).unwrap(),
            Command::Search(SearchArgs {
                pattern: "TODO".to_string(),
                path: PathBuf::from("."),
                ignore_case: false,
                count_only: false,
                extension: None,
                threads: None,
            })
        );
    }

    #[test]
    fn search_flags() {
        match parse(&args(&[
            "search",
            "todo",
            "src",
            "-i",
            "--ext=rs",
            "--threads",
            "2",
        ]))
        .unwrap()
        {
            Command::Search(s) => {
                assert!(s.ignore_case);
                assert_eq!(s.extension.as_deref(), Some("rs"));
                assert_eq!(s.threads, Some(2));
            }
            other => panic!("expected Search, got {other:?}"),
        }
    }

    #[test]
    fn serve_defaults_and_flags() {
        match parse(&args(&["serve"])).unwrap() {
            Command::Serve(s) => {
                assert_eq!(s.host, "127.0.0.1");
                assert_eq!(s.port, 8080);
                assert_eq!(s.path, PathBuf::from("."));
            }
            other => panic!("expected Serve, got {other:?}"),
        }
        match parse(&args(&["serve", "--port=9090", "/tmp"])).unwrap() {
            Command::Serve(s) => {
                assert_eq!(s.port, 9090);
                assert_eq!(s.path, PathBuf::from("/tmp"));
            }
            other => panic!("expected Serve, got {other:?}"),
        }
        assert!(parse(&args(&["serve", "--port", "99999"])).is_err());
    }

    #[test]
    fn unknown_command_and_bad_threads_are_usage_errors() {
        assert_eq!(parse(&args(&["nope"])).unwrap_err().exit_code(), 2);
        assert_eq!(
            parse(&args(&["search", "x", "--threads", "0"]))
                .unwrap_err()
                .exit_code(),
            2
        );
        assert!(parse(&args(&["search"])).is_err());
    }
}
