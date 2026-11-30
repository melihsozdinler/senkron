//! Reading and atomically writing text files.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use crate::{CoreError, Result};

/// Largest text file the editor opens: far beyond any Markdown document, and
/// small enough to hold in memory several times over.
pub const MAX_TEXT_BYTES: u64 = 64 * 1024 * 1024;

/// Numbers the temporary files of this process, so that two writes to the
/// same path never share one.
static WRITE_SEQUENCE: AtomicU64 = AtomicU64::new(0);

/// Reads a file as UTF-8 text. A leading byte-order mark is kept (as U+FEFF)
/// so the caller can write the file back byte-for-byte.
pub fn read_text(path: &Path) -> Result<String> {
    let size = fs::metadata(path).map_err(|e| CoreError::io(path, e))?.len();
    if size > MAX_TEXT_BYTES {
        return Err(CoreError::TooLarge {
            path: path.to_path_buf(),
            size,
            max: MAX_TEXT_BYTES,
        });
    }
    let bytes = fs::read(path).map_err(|e| CoreError::io(path, e))?;
    String::from_utf8(bytes).map_err(|_| CoreError::NotUtf8(path.to_path_buf()))
}

/// Reads a file's raw bytes, refusing files larger than `max_bytes`.
pub fn read_bytes(path: &Path, max_bytes: u64) -> Result<Vec<u8>> {
    let size = fs::metadata(path).map_err(|e| CoreError::io(path, e))?.len();
    if size > max_bytes {
        return Err(CoreError::TooLarge {
            path: path.to_path_buf(),
            size,
            max: max_bytes,
        });
    }
    fs::read(path).map_err(|e| CoreError::io(path, e))
}

/// Creates a folder with any missing parents. An existing folder is fine; a
/// file in the way is an error.
pub fn create_folder(path: &Path) -> Result<()> {
    fs::create_dir_all(path).map_err(|e| CoreError::io(path, e))
}

/// Where a write to `path` should land: the file itself, or what a link at
/// `path` points to, even when that does not exist yet.
fn link_target(path: &Path) -> PathBuf {
    if let Ok(resolved) = fs::canonicalize(path) {
        return resolved;
    }
    match fs::read_link(path) {
        // A link to a file that is not there: create the file, keep the link.
        Ok(pointed) => match path.parent() {
            Some(parent) => parent.join(pointed),
            None => pointed,
        },
        Err(_) => path.to_path_buf(),
    }
}

/// Writes text to `path`; see `write_atomic`.
pub fn write_text_atomic(path: &Path, contents: &str) -> Result<()> {
    write_atomic(path, contents.as_bytes())
}

/// Writes `contents` to `path` without ever leaving a half-written file:
/// the data goes to a temporary sibling first and is then renamed over the
/// target. Symlinks are followed and existing permissions are preserved.
pub fn write_atomic(path: &Path, contents: &[u8]) -> Result<()> {
    // Write through symlinks instead of replacing the link itself.
    let target = link_target(path);
    let existing = fs::metadata(&target).ok();
    if existing.as_ref().is_some_and(|meta| meta.permissions().readonly()) {
        return Err(CoreError::ReadOnly(target));
    }
    let dir = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or_else(|| CoreError::NoParent(target.clone()))?;
    let file_name = target
        .file_name()
        .ok_or_else(|| CoreError::NoParent(target.clone()))?;

    let mut tmp_name = std::ffi::OsString::from(".");
    tmp_name.push(file_name);
    tmp_name.push(format!(
        ".{}-{}.senkron-tmp",
        std::process::id(),
        WRITE_SEQUENCE.fetch_add(1, Ordering::Relaxed)
    ));
    let tmp: PathBuf = dir.join(tmp_name);

    let result = (|| {
        // `create_new` refuses to reuse a file somebody else is writing.
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        // Private from the first byte when the file being replaced is private.
        #[cfg(unix)]
        if let Some(meta) = &existing {
            use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
            options.mode(meta.permissions().mode());
        }
        let mut file = options.open(&tmp).map_err(|e| CoreError::io(&tmp, e))?;
        file.write_all(contents)
            .map_err(|e| CoreError::io(&tmp, e))?;
        file.sync_all().map_err(|e| CoreError::io(&tmp, e))?;
        drop(file);
        if let Some(meta) = &existing {
            fs::set_permissions(&tmp, meta.permissions()).map_err(|e| CoreError::io(&tmp, e))?;
        }
        fs::rename(&tmp, &target).map_err(|e| CoreError::io(&target, e))?;
        // Make the new name itself survive a power cut, where the system allows.
        #[cfg(unix)]
        if let Ok(folder) = fs::File::open(dir) {
            let _ = folder.sync_all();
        }
        Ok(())
    })();

    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn creates_folders_with_parents_and_accepts_existing_ones() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("a/b/Notes");
        create_folder(&path).unwrap();
        assert!(path.is_dir());
        fs::write(path.join("keep.md"), "x").unwrap();
        create_folder(&path).unwrap();
        assert_eq!(fs::read_to_string(path.join("keep.md")).unwrap(), "x");

        let file = dir.path().join("file");
        fs::write(&file, "").unwrap();
        assert!(matches!(create_folder(&file), Err(CoreError::Io { .. })));
    }

    #[test]
    fn concurrent_writes_never_mix_or_fail() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("note.md");
        let a = "A".repeat(200_000);
        let b = "B".repeat(50_000);
        for _ in 0..40 {
            std::thread::scope(|scope| {
                let first = scope.spawn(|| write_text_atomic(&path, &a));
                let second = scope.spawn(|| write_text_atomic(&path, &b));
                first.join().unwrap().unwrap();
                second.join().unwrap().unwrap();
            });
            let written = fs::read_to_string(&path).unwrap();
            assert!(written == a || written == b, "the file is a mix of both writes");
        }
        let leftovers = fs::read_dir(dir.path()).unwrap().count();
        assert_eq!(leftovers, 1, "temporary files were left behind");
    }

    #[test]
    fn writes_bytes_that_are_not_text() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("export.docx");
        let bytes = [0x50, 0x4b, 0x03, 0x04, 0x00, 0xff, 0xfe];
        write_atomic(&path, &bytes).unwrap();
        assert_eq!(fs::read(&path).unwrap(), bytes);
        write_atomic(&path, &[]).unwrap();
        assert_eq!(fs::read(&path).unwrap(), [0u8; 0]);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn refuses_text_files_beyond_the_limit() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("huge.md");
        let file = fs::File::create(&path).unwrap();
        file.set_len(MAX_TEXT_BYTES + 1).unwrap();
        assert!(matches!(read_text(&path), Err(CoreError::TooLarge { .. })));
    }

    #[cfg(unix)]
    #[test]
    fn refuses_to_replace_a_read_only_file() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempdir().unwrap();
        let path = dir.path().join("locked.md");
        fs::write(&path, "keep").unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o444)).unwrap();
        assert!(matches!(
            write_text_atomic(&path, "new"),
            Err(CoreError::ReadOnly(_))
        ));
        assert_eq!(fs::read_to_string(&path).unwrap(), "keep");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn writes_through_a_link_whose_file_is_missing() {
        let dir = tempdir().unwrap();
        fs::create_dir(dir.path().join("real")).unwrap();
        let link = dir.path().join("note.md");
        std::os::unix::fs::symlink("real/note.md", &link).unwrap();
        write_text_atomic(&link, "hello").unwrap();
        assert!(fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
        assert_eq!(fs::read_to_string(dir.path().join("real/note.md")).unwrap(), "hello");
    }

    #[test]
    fn round_trips_text_byte_for_byte() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("note.md");
        let text = "\u{feff}# Başlık\r\n\r\nsatır\r\n";
        write_text_atomic(&path, text).unwrap();
        assert_eq!(fs::read(&path).unwrap(), text.as_bytes());
        assert_eq!(read_text(&path).unwrap(), text);
    }

    #[test]
    fn overwrites_existing_file_and_leaves_no_temp_file() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "old").unwrap();
        write_text_atomic(&path, "new").unwrap();
        assert_eq!(read_text(&path).unwrap(), "new");
        let names: Vec<_> = fs::read_dir(dir.path())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(names, vec![std::ffi::OsString::from("note.md")]);
    }

    #[cfg(unix)]
    #[test]
    fn preserves_permissions() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "old").unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600)).unwrap();
        write_text_atomic(&path, "new").unwrap();
        let mode = fs::metadata(&path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
    }

    #[cfg(unix)]
    #[test]
    fn writes_through_symlinks() {
        let dir = tempdir().unwrap();
        let real = dir.path().join("real.md");
        let link = dir.path().join("link.md");
        fs::write(&real, "old").unwrap();
        std::os::unix::fs::symlink(&real, &link).unwrap();
        write_text_atomic(&link, "new").unwrap();
        assert!(fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
        assert_eq!(read_text(&real).unwrap(), "new");
    }

    #[test]
    fn reads_bytes_up_to_the_limit() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("pic.png");
        fs::write(&path, [0u8, 159, 146, 150]).unwrap();
        assert_eq!(read_bytes(&path, 4).unwrap(), vec![0u8, 159, 146, 150]);
        let err = read_bytes(&path, 3).unwrap_err();
        assert!(matches!(err, CoreError::TooLarge { size: 4, max: 3, .. }));
        assert!(err.to_string().contains("pic.png"));
        assert!(matches!(
            read_bytes(&dir.path().join("none.png"), 10).unwrap_err(),
            CoreError::Io { .. }
        ));
    }

    #[test]
    fn read_reports_missing_file() {
        let dir = tempdir().unwrap();
        let err = read_text(&dir.path().join("missing.md")).unwrap_err();
        assert!(matches!(err, CoreError::Io { .. }));
        assert!(err.to_string().contains("missing.md"));
    }

    #[test]
    fn read_rejects_non_utf8() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("bin.md");
        fs::write(&path, [0xff, 0xfe, 0x00]).unwrap();
        assert!(matches!(read_text(&path).unwrap_err(), CoreError::NotUtf8(_)));
    }

    #[test]
    fn write_fails_cleanly_when_folder_is_missing() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("nope").join("note.md");
        assert!(matches!(
            write_text_atomic(&path, "x").unwrap_err(),
            CoreError::Io { .. }
        ));
    }

    #[test]
    fn write_rejects_path_without_parent() {
        assert!(matches!(
            write_text_atomic(Path::new("/"), "x").unwrap_err(),
            CoreError::NoParent(_)
        ));
    }
}
