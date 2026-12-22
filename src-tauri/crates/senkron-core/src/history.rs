//! Earlier versions of documents, kept outside the folders they live in.
//!
//! Every document has a folder of its own under the store, named after its
//! path. A version is one file there, `<time>-<kind>.md`, holding the text
//! exactly as it was on disk. Versions made by saving are thinned out: a new
//! one replaces the last when both fall into the same few minutes, so an
//! afternoon of automatic saves does not push out last week. Versions taken
//! when a document was opened or put back are always kept until they are the
//! oldest beyond the limit.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::files::{read_text, write_text_atomic};
use crate::{CoreError, Result};

/// How many versions of one document are kept.
pub const MAX_VERSIONS: usize = 60;
/// Saves closer together than this count as one version.
pub const SAVE_WINDOW_MS: u64 = 5 * 60 * 1000;
/// Documents larger than this are not copied.
pub const MAX_VERSION_BYTES: usize = 4 * 1024 * 1024;

/// Why a version was taken.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// The document as it was found when it was opened, or before it was put back.
    Kept,
    /// The document as it was saved.
    Saved,
}

impl Kind {
    fn letter(self) -> char {
        match self {
            Kind::Kept => 'k',
            Kind::Saved => 's',
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Version {
    /// When it was taken, in milliseconds since 1970. Also what names it.
    pub id: u64,
    /// Its size in bytes.
    pub size: u64,
}

/// The folder that holds the versions of the document at `doc`.
fn folder(store: &Path, doc: &str) -> PathBuf {
    // FNV-1a: the same name for the same path on every run and every version.
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in doc.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    store.join(format!("{hash:016x}"))
}

/// The versions in `dir` as (time, kind letter, file), oldest first.
fn entries(dir: &Path) -> Vec<(u64, char, PathBuf)> {
    let Ok(read) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut found: Vec<(u64, char, PathBuf)> = read
        .filter_map(|entry| entry.ok())
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            let (time, kind) = name.strip_suffix(".md")?.split_once('-')?;
            let kind = kind.chars().next().filter(|_| kind.len() == 1)?;
            Some((time.parse().ok()?, kind, entry.path()))
        })
        .collect();
    found.sort();
    found
}

/// Keeps `contents` as a version of `doc` taken at `now`. Text that is the
/// same as the newest version is not kept twice. Resolves to whether a
/// version was written.
pub fn save(store: &Path, doc: &str, contents: &str, kind: Kind, now: u64) -> Result<bool> {
    if contents.len() > MAX_VERSION_BYTES {
        return Ok(false);
    }
    let dir = folder(store, doc);
    let mut known = entries(&dir);
    if let Some((time, letter, newest)) = known.last() {
        if read_text(newest).is_ok_and(|text| text == contents) {
            // The same text again; asked to stay, it is no longer one a later save may replace.
            if kind == Kind::Kept && *letter == 's' {
                let _ = fs::rename(newest, dir.join(format!("{time}-{}.md", kind.letter())));
            }
            return Ok(false);
        }
    }
    fs::create_dir_all(&dir).map_err(|e| CoreError::io(&dir, e))?;
    // Never earlier than the newest, whatever the clock says.
    let time = known.last().map_or(now, |(newest, _, _)| now.max(newest + 1));
    let path = dir.join(format!("{time}-{}.md", kind.letter()));
    write_text_atomic(&path, contents)?;
    let _ = write_text_atomic(&dir.join("path.txt"), doc);

    if kind == Kind::Saved {
        if let Some((newest, 's', file)) = known.last() {
            if newest / SAVE_WINDOW_MS == now / SAVE_WINDOW_MS {
                let _ = fs::remove_file(file);
                known.pop();
            }
        }
    }
    let extra = (known.len() + 1).saturating_sub(MAX_VERSIONS);
    for (_, _, file) in known.iter().take(extra) {
        let _ = fs::remove_file(file);
    }
    Ok(true)
}

/// The versions of `doc`, newest first.
pub fn list(store: &Path, doc: &str) -> Vec<Version> {
    entries(&folder(store, doc))
        .into_iter()
        .rev()
        .map(|(id, _, file)| Version {
            id,
            size: fs::metadata(&file).map(|data| data.len()).unwrap_or(0),
        })
        .collect()
}

/// The text of one version.
pub fn read(store: &Path, doc: &str, id: u64) -> Result<String> {
    let dir = folder(store, doc);
    let found = entries(&dir).into_iter().find(|(time, _, _)| *time == id);
    match found {
        Some((_, _, file)) => read_text(&file),
        None => Err(CoreError::io(
            dir.join(id.to_string()),
            std::io::Error::from(std::io::ErrorKind::NotFound),
        )),
    }
}

/// Deletes every version kept of `doc`. A document without versions is fine.
pub fn clear(store: &Path, doc: &str) -> Result<()> {
    let dir = folder(store, doc);
    match fs::remove_dir_all(&dir) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
            Err(CoreError::io(&dir, error))
        }
        _ => Ok(()),
    }
}

/// Takes the versions of a document along when it gets another path. Versions
/// already kept under the new path stay; the ones that came along join them.
pub fn rename(store: &Path, from: &str, to: &str) -> Result<()> {
    let old = folder(store, from);
    let new = folder(store, to);
    if old == new || !old.is_dir() {
        return Ok(());
    }
    if !new.exists() {
        fs::rename(&old, &new).map_err(|e| CoreError::io(&old, e))?;
    } else {
        for (_, _, file) in entries(&old) {
            if let Some(name) = file.file_name() {
                let target = new.join(name);
                if !target.exists() {
                    let _ = fs::rename(&file, target);
                }
            }
        }
        let _ = fs::remove_dir_all(&old);
    }
    let _ = write_text_atomic(&new.join("path.txt"), to);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    const DOC: &str = "/w/plan.md";
    const MINUTE: u64 = 60 * 1000;

    fn texts(store: &Path, doc: &str) -> Vec<String> {
        list(store, doc)
            .iter()
            .map(|version| read(store, doc, version.id).unwrap())
            .collect()
    }

    #[test]
    fn keeps_versions_newest_first() {
        let store = tempdir().unwrap();
        assert!(list(store.path(), DOC).is_empty());
        assert!(save(store.path(), DOC, "one", Kind::Kept, 1000).unwrap());
        assert!(save(store.path(), DOC, "two é", Kind::Saved, 10 * MINUTE).unwrap());
        let versions = list(store.path(), DOC);
        assert_eq!(versions.len(), 2);
        assert_eq!(versions[0], Version { id: 10 * MINUTE, size: 6 });
        assert_eq!(texts(store.path(), DOC), ["two é", "one"]);
        let dir = folder(store.path(), DOC);
        assert_eq!(fs::read_to_string(dir.join("path.txt")).unwrap(), DOC);
    }

    #[test]
    fn does_not_keep_the_same_text_twice_in_a_row() {
        let store = tempdir().unwrap();
        assert!(save(store.path(), DOC, "same", Kind::Kept, 1000).unwrap());
        assert!(!save(store.path(), DOC, "same", Kind::Saved, 2000).unwrap());
        assert!(save(store.path(), DOC, "other", Kind::Saved, 3000).unwrap());
        assert!(save(store.path(), DOC, "same", Kind::Saved, 30 * MINUTE).unwrap());
        assert_eq!(texts(store.path(), DOC), ["same", "other", "same"]);
    }

    #[test]
    fn saves_close_together_count_as_one() {
        let store = tempdir().unwrap();
        save(store.path(), DOC, "opened", Kind::Kept, 10 * MINUTE).unwrap();
        save(store.path(), DOC, "a", Kind::Saved, 10 * MINUTE + 1000).unwrap();
        save(store.path(), DOC, "ab", Kind::Saved, 11 * MINUTE).unwrap();
        save(store.path(), DOC, "abc", Kind::Saved, 14 * MINUTE).unwrap();
        // What was there when it was opened is never replaced by a save.
        assert_eq!(texts(store.path(), DOC), ["abc", "opened"]);
        save(store.path(), DOC, "abcd", Kind::Saved, 15 * MINUTE).unwrap();
        save(store.path(), DOC, "put back", Kind::Kept, 15 * MINUTE + 5).unwrap();
        save(store.path(), DOC, "abcde", Kind::Saved, 15 * MINUTE + 10).unwrap();
        assert_eq!(
            texts(store.path(), DOC),
            ["abcde", "put back", "abcd", "abc", "opened"]
        );
    }

    #[test]
    fn forgets_the_oldest_beyond_the_limit() {
        let store = tempdir().unwrap();
        for index in 0..(MAX_VERSIONS as u64 + 3) {
            save(store.path(), DOC, &format!("v{index}"), Kind::Kept, index + 1).unwrap();
        }
        let kept = texts(store.path(), DOC);
        assert_eq!(kept.len(), MAX_VERSIONS);
        assert_eq!(kept[0], format!("v{}", MAX_VERSIONS + 2));
        assert_eq!(kept[MAX_VERSIONS - 1], "v3");
    }

    #[test]
    fn a_clock_that_went_back_does_not_reorder_versions() {
        let store = tempdir().unwrap();
        save(store.path(), DOC, "first", Kind::Kept, 5000).unwrap();
        save(store.path(), DOC, "second", Kind::Kept, 4000).unwrap();
        assert_eq!(texts(store.path(), DOC), ["second", "first"]);
        assert_eq!(list(store.path(), DOC)[0].id, 5001);
    }

    #[test]
    fn skips_documents_that_are_too_large() {
        let store = tempdir().unwrap();
        let huge = "x".repeat(MAX_VERSION_BYTES + 1);
        assert!(!save(store.path(), DOC, &huge, Kind::Saved, 1000).unwrap());
        assert!(list(store.path(), DOC).is_empty());
    }

    #[test]
    fn keeps_documents_apart_and_ignores_other_files() {
        let store = tempdir().unwrap();
        save(store.path(), DOC, "plan", Kind::Kept, 1000).unwrap();
        save(store.path(), "/w/other.md", "other", Kind::Kept, 1000).unwrap();
        let dir = folder(store.path(), DOC);
        fs::write(dir.join("notes.md"), "stray").unwrap();
        fs::write(dir.join("12-xy.md"), "stray").unwrap();
        fs::write(dir.join("abc-s.md"), "stray").unwrap();
        assert_eq!(texts(store.path(), DOC), ["plan"]);
        assert_eq!(texts(store.path(), "/w/other.md"), ["other"]);
        assert!(matches!(read(store.path(), DOC, 77), Err(CoreError::Io { .. })));
    }

    #[test]
    fn versions_follow_a_document_to_its_new_path() {
        let store = tempdir().unwrap();
        save(store.path(), DOC, "plan", Kind::Kept, 1000).unwrap();
        rename(store.path(), DOC, "/w/done/plan.md").unwrap();
        assert!(list(store.path(), DOC).is_empty());
        assert_eq!(texts(store.path(), "/w/done/plan.md"), ["plan"]);
        let dir = folder(store.path(), "/w/done/plan.md");
        assert_eq!(fs::read_to_string(dir.join("path.txt")).unwrap(), "/w/done/plan.md");
        // Nothing to take along is not an error, and neither is staying put.
        rename(store.path(), "/w/none.md", "/w/some.md").unwrap();
        rename(store.path(), "/w/done/plan.md", "/w/done/plan.md").unwrap();
        assert_eq!(texts(store.path(), "/w/done/plan.md"), ["plan"]);
    }

    #[test]
    fn versions_join_the_ones_already_at_the_new_path() {
        let store = tempdir().unwrap();
        save(store.path(), "/w/a.md", "from a", Kind::Kept, 1000).unwrap();
        save(store.path(), "/w/a.md", "clash", Kind::Kept, 2000).unwrap();
        save(store.path(), "/w/b.md", "from b", Kind::Kept, 2000).unwrap();
        rename(store.path(), "/w/a.md", "/w/b.md").unwrap();
        assert_eq!(texts(store.path(), "/w/b.md"), ["from b", "from a"]);
        assert!(list(store.path(), "/w/a.md").is_empty());
    }

    #[test]
    fn a_saved_version_asked_to_stay_is_not_replaced_by_the_next_save() {
        let store = tempfile::tempdir().unwrap();
        let doc = "/w/a.md";
        assert!(save(store.path(), doc, "before", Kind::Saved, 1_000).unwrap());
        // The same text, now to be kept: nothing new, but it stays.
        assert!(!save(store.path(), doc, "before", Kind::Kept, 2_000).unwrap());
        assert!(save(store.path(), doc, "after", Kind::Saved, 3_000).unwrap());
        let texts: Vec<String> = list(store.path(), doc)
            .iter()
            .map(|version| read(store.path(), doc, version.id).unwrap())
            .collect();
        assert_eq!(texts, ["after", "before"]);
    }

    #[test]
    fn clears_the_versions_of_one_document_only() {
        let store = tempdir().unwrap();
        save(store.path(), DOC, "one", Kind::Kept, 1000).unwrap();
        save(store.path(), DOC, "two", Kind::Kept, 2000).unwrap();
        save(store.path(), "/w/other.md", "kept", Kind::Kept, 1000).unwrap();
        clear(store.path(), DOC).unwrap();
        assert!(list(store.path(), DOC).is_empty());
        assert_eq!(texts(store.path(), "/w/other.md"), ["kept"]);
        // Nothing left to delete is not an error, and saving goes on after it.
        clear(store.path(), DOC).unwrap();
        assert!(save(store.path(), DOC, "three", Kind::Saved, 3000).unwrap());
        assert_eq!(texts(store.path(), DOC), ["three"]);
    }
}
