//! Storing pasted or dropped files next to a document.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use crate::{CoreError, Result};

/// Writes `bytes` into `dir` (created if needed) under `name`. When a file
/// of that name exists, a number is appended (`photo-2.png`) so nothing is
/// ever overwritten. Returns the path that was written.
pub fn save_unique(dir: &Path, name: &str, bytes: &[u8]) -> Result<PathBuf> {
    // Only a bare file name is accepted: no folders, no "..".
    let name = Path::new(name)
        .file_name()
        .filter(|n| *n == std::ffi::OsStr::new(name))
        .and_then(|n| n.to_str())
        .ok_or_else(|| CoreError::InvalidName(name.to_string()))?;
    fs::create_dir_all(dir).map_err(|e| CoreError::io(dir, e))?;

    let (stem, extension) = match name.rfind('.') {
        Some(dot) if dot > 0 => (&name[..dot], &name[dot..]),
        _ => (name, ""),
    };
    for attempt in 1..10_000 {
        let candidate = if attempt == 1 {
            dir.join(name)
        } else {
            dir.join(format!("{stem}-{attempt}{extension}"))
        };
        // `create_new` fails if the file exists, so two saves cannot collide.
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&candidate)
        {
            Ok(mut file) => {
                file.write_all(bytes)
                    .map_err(|e| CoreError::io(&candidate, e))?;
                return Ok(candidate);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(CoreError::io(&candidate, e)),
        }
    }
    Err(CoreError::InvalidName(name.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn creates_the_folder_and_writes_the_file() {
        let dir = tempdir().unwrap();
        let assets = dir.path().join("assets");
        let path = save_unique(&assets, "photo.png", &[1, 2, 3]).unwrap();
        assert_eq!(path, assets.join("photo.png"));
        assert_eq!(fs::read(path).unwrap(), vec![1, 2, 3]);
    }

    #[test]
    fn never_overwrites_an_existing_file() {
        let dir = tempdir().unwrap();
        let first = save_unique(dir.path(), "photo.png", b"one").unwrap();
        let second = save_unique(dir.path(), "photo.png", b"two").unwrap();
        let third = save_unique(dir.path(), "photo.png", b"three").unwrap();
        assert_eq!(second, dir.path().join("photo-2.png"));
        assert_eq!(third, dir.path().join("photo-3.png"));
        assert_eq!(fs::read(first).unwrap(), b"one");
        assert_eq!(fs::read(second).unwrap(), b"two");
    }

    #[test]
    fn numbers_names_without_an_extension_and_dotfiles() {
        let dir = tempdir().unwrap();
        save_unique(dir.path(), "notes", b"a").unwrap();
        assert_eq!(
            save_unique(dir.path(), "notes", b"b").unwrap(),
            dir.path().join("notes-2")
        );
        save_unique(dir.path(), ".env", b"a").unwrap();
        assert_eq!(
            save_unique(dir.path(), ".env", b"b").unwrap(),
            dir.path().join(".env-2")
        );
    }

    #[test]
    fn rejects_names_that_point_outside_the_folder() {
        let dir = tempdir().unwrap();
        for name in ["../evil.png", "sub/evil.png", "/abs.png", "..", ""] {
            let err = save_unique(dir.path(), name, b"x").unwrap_err();
            assert!(matches!(err, CoreError::InvalidName(_)), "{name}");
        }
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn reports_an_unwritable_folder() {
        let dir = tempdir().unwrap();
        let file = dir.path().join("not-a-folder");
        fs::write(&file, "x").unwrap();
        assert!(matches!(
            save_unique(&file, "a.png", b"x").unwrap_err(),
            CoreError::Io { .. }
        ));
    }
}
