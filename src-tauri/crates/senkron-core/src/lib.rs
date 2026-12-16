//! Shell-independent logic for Senkron.
//!
//! Nothing in this crate depends on Tauri, so everything here is testable
//! with plain `cargo test`. The Tauri commands in `src-tauri/src` are thin
//! wrappers around these functions.

pub mod access;
pub mod assistant;
pub mod assets;
pub mod cloud;
pub mod entries;
pub mod files;
pub mod history;
pub mod search;
pub mod tree;

use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum CoreError {
    #[error("{path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("{0} is not valid UTF-8 text")]
    NotUtf8(PathBuf),
    #[error("{path} is too large ({size} bytes; the limit is {max})")]
    TooLarge { path: PathBuf, size: u64, max: u64 },
    #[error("\"{0}\" is not a valid file name")]
    InvalidName(String),
    #[error("{0} already exists")]
    Exists(PathBuf),
    #[error("{0} is not a folder")]
    NotADirectory(PathBuf),
    #[error("{0} is read-only")]
    ReadOnly(PathBuf),
    #[error("{0} has no parent folder")]
    NoParent(PathBuf),
    #[error(
        "Senkron has not been given access to {0}. Open the file or its folder from the menu first."
    )]
    NotAllowed(PathBuf),
}

impl CoreError {
    pub(crate) fn io(path: impl Into<PathBuf>, source: std::io::Error) -> Self {
        CoreError::Io {
            path: path.into(),
            source,
        }
    }
}

pub type Result<T> = std::result::Result<T, CoreError>;
