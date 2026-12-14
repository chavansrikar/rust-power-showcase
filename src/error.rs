//! Typed errors with `Result` propagation — idiomatic Rust instead of
//! exceptions or null checks. Every fallible path returns `RushError`
//! and `?` unwinds it to `main`, where it becomes a clean exit code.

use std::fmt;
use std::path::PathBuf;

#[derive(Debug)]
pub enum RushError {
    /// An I/O failure tied to a specific path.
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
    /// The user typed something we cannot interpret.
    Usage(String),
    /// A flag got a value outside its valid range.
    InvalidValue {
        flag: String,
        value: String,
        reason: String,
    },
}

pub type Result<T> = std::result::Result<T, RushError>;

impl RushError {
    pub fn io(path: impl Into<PathBuf>, source: std::io::Error) -> Self {
        RushError::Io {
            path: path.into(),
            source,
        }
    }

    /// Unix-style exit codes: 2 for usage errors, 1 for runtime failures.
    pub fn exit_code(&self) -> i32 {
        match self {
            RushError::Usage(_) | RushError::InvalidValue { .. } => 2,
            RushError::Io { .. } => 1,
        }
    }
}

impl fmt::Display for RushError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RushError::Io { path, source } if path.as_os_str().is_empty() => write!(f, "{source}"),
            RushError::Io { path, source } => write!(f, "{}: {source}", path.display()),
            RushError::Usage(msg) => write!(f, "{msg}"),
            RushError::InvalidValue {
                flag,
                value,
                reason,
            } => {
                write!(f, "invalid value '{value}' for {flag}: {reason}")
            }
        }
    }
}

impl std::error::Error for RushError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            RushError::Io { source, .. } => Some(source),
            _ => None,
        }
    }
}

impl From<std::io::Error> for RushError {
    fn from(source: std::io::Error) -> Self {
        RushError::Io {
            path: PathBuf::new(),
            source,
        }
    }
}
