//! RustRush — a parallel code search & codebase analyzer.
//!
//! Everything lives in `main` returning an exit code computed from a
//! `Result` chain: parse args -> dispatch on the `Command` enum ->
//! run -> map typed errors to Unix-style exit codes (0/1/2).

mod bench;
mod cli;
mod dupes;
mod error;
mod games;
mod search;
mod serve;
mod stats;
mod util;
mod walker;

use error::Result;

fn main() {
    std::process::exit(match real_main() {
        Ok(code) => code,
        Err(e) => {
            eprintln!("rustrush: error: {e}");
            e.exit_code()
        }
    });
}

fn real_main() -> Result<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match cli::parse(&args)? {
        cli::Command::Help => {
            println!("{}", cli::HELP);
            Ok(0)
        }
        cli::Command::Search(a) => search::run(a),
        cli::Command::Stats(a) => stats::run(a),
        cli::Command::Dupes(a) => dupes::run(a),
        cli::Command::Bench(a) => bench::run(a),
        cli::Command::Serve(a) => serve::run(a),
    }
}
