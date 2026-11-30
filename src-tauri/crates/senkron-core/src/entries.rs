//! Creating and renaming the files and folders of a workspace.
//!
//! Nothing here replaces what is already on disk: a name that is taken is an
//! error the user gets to see.

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use crate::{CoreError, Result};

/// Creates an empty file. A file or folder already at `path` is left alone.
pub fn create_file(path: &Path) -> Result<()> {
    match fs::OpenOptions::new().write(true).create_new(true).open(path) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => Err(CoreError::Exists(path.to_path_buf())),
        Err(e) => Err(CoreError::io(path, e)),
    }
}

/// Whether both paths name one entry, as happens when only the case of a name
/// changes on a disk that ignores case.
fn same_entry(from: &Path, to: &Path) -> bool {
    let lower = |path: &Path| path.file_name().map(|name| name.to_string_lossy().to_lowercase());
    from.parent() == to.parent()
        && lower(from) == lower(to)
        && match (fs::canonicalize(from), fs::canonicalize(to)) {
            (Ok(a), Ok(b)) => a == b,
            _ => false,
        }
}

/// Gives a file or folder a new name. Anything already at `to` stays as it is
/// and the rename is refused.
///
/// The check and the rename are two steps, so an entry created at `to` by
/// another program in between could still be replaced; the standard library
/// offers no rename that refuses on its own.
pub fn rename(from: &Path, to: &Path) -> Result<()> {
    fs::symlink_metadata(from).map_err(|e| CoreError::io(from, e))?;
    if fs::symlink_metadata(to).is_ok() && !same_entry(from, to) {
        return Err(CoreError::Exists(to.to_path_buf()));
    }
    fs::rename(from, to).map_err(|e| CoreError::io(from, e))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn creates_an_empty_file_once() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("new.md");
        create_file(&path).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "");

        fs::write(&path, "kept").unwrap();
        assert!(matches!(create_file(&path), Err(CoreError::Exists(_))));
        assert_eq!(fs::read_to_string(&path).unwrap(), "kept");
        // A folder in the way is not replaced either.
        fs::create_dir(dir.path().join("taken")).unwrap();
        assert!(matches!(create_file(&dir.path().join("taken")), Err(CoreError::Exists(_))));
    }

    #[test]
    fn reports_a_folder_that_is_missing() {
        let dir = tempdir().unwrap();
        let err = create_file(&dir.path().join("missing/new.md")).unwrap_err();
        assert!(matches!(err, CoreError::Io { .. }));
    }

    #[test]
    fn renames_files_and_folders() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("a.md"), "text").unwrap();
        rename(&dir.path().join("a.md"), &dir.path().join("b.md")).unwrap();
        assert!(!dir.path().join("a.md").exists());
        assert_eq!(fs::read_to_string(dir.path().join("b.md")).unwrap(), "text");

        fs::create_dir(dir.path().join("notes")).unwrap();
        fs::rename(dir.path().join("b.md"), dir.path().join("notes/b.md")).unwrap();
        rename(&dir.path().join("notes"), &dir.path().join("ideas")).unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("ideas/b.md")).unwrap(), "text");
    }

    #[test]
    fn never_replaces_what_is_already_there() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("a.md"), "a").unwrap();
        fs::write(dir.path().join("b.md"), "b").unwrap();
        fs::create_dir(dir.path().join("folder")).unwrap();
        for taken in ["b.md", "folder"] {
            let err = rename(&dir.path().join("a.md"), &dir.path().join(taken)).unwrap_err();
            assert!(matches!(err, CoreError::Exists(_)));
        }
        assert_eq!(fs::read_to_string(dir.path().join("a.md")).unwrap(), "a");
        assert_eq!(fs::read_to_string(dir.path().join("b.md")).unwrap(), "b");
    }

    #[test]
    fn reports_an_entry_that_is_gone() {
        let dir = tempdir().unwrap();
        let err = rename(&dir.path().join("gone.md"), &dir.path().join("b.md")).unwrap_err();
        assert!(matches!(err, CoreError::Io { .. }));
    }

    #[test]
    fn changes_only_the_case_of_a_name() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("notes.md"), "text").unwrap();
        rename(&dir.path().join("notes.md"), &dir.path().join("Notes.md")).unwrap();
        let names: Vec<String> = fs::read_dir(dir.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, ["Notes.md"]);
        // The same name again changes nothing and is not an error.
        rename(&dir.path().join("Notes.md"), &dir.path().join("Notes.md")).unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("Notes.md")).unwrap(), "text");
    }

    #[cfg(unix)]
    #[test]
    fn renames_a_link_and_not_what_it_points_to() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("real.md"), "text").unwrap();
        std::os::unix::fs::symlink(dir.path().join("real.md"), dir.path().join("link.md")).unwrap();
        rename(&dir.path().join("link.md"), &dir.path().join("alias.md")).unwrap();
        assert!(dir.path().join("real.md").exists());
        assert!(fs::symlink_metadata(dir.path().join("alias.md")).unwrap().is_symlink());
        // A link that points nowhere still occupies its name.
        std::os::unix::fs::symlink(dir.path().join("nowhere"), dir.path().join("dangling.md")).unwrap();
        let err = rename(&dir.path().join("real.md"), &dir.path().join("dangling.md")).unwrap_err();
        assert!(matches!(err, CoreError::Exists(_)));
    }
}
