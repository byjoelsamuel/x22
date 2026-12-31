//! Follows whatever other apps are playing through Windows' own media controls (the ones
//! behind the volume pop-up), and passes button presses back to them.
//!
//! stdout: one JSON object per line whenever something changes.
//! stdin:  play | pause | toggle | next | prev | seek <ms>, one per line. It ends when stdin does.
#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(windows)]
mod follow;
#[cfg_attr(not(windows), allow(dead_code))]
mod text;

#[cfg(windows)]
fn main() {
    if let Err(e) = follow::run() {
        eprintln!("{e}");
        std::process::exit(1);
    }
}

#[cfg(not(windows))]
fn main() {
    eprintln!("Only for Windows");
    std::process::exit(1);
}
