//! Which parts of the disk the editor may touch.
//!
//! The window asks for files by path. Left unchecked, anything that managed to
//! run script inside it could read or overwrite any file the user can. So the
//! shell only serves paths inside folders the user handed over themselves: by
//! picking them in a system dialog, or because they are a known cloud folder.
//! The window cannot add to that list on its own.

use std::path::{Component, Path, PathBuf};

use crate::{CoreError, Result};

/// How many folders are remembered; the ones used longest ago go first.
pub const MAX_ROOTS: usize = 64;

#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Access {
    /// Resolved folders, the most recently granted last.
    roots: Vec<PathBuf>,
}

impl Access {
    /// Restores the folders saved by an earlier session.
    pub fn from_roots(roots: impl IntoIterator<Item = PathBuf>) -> Self {
        let mut access = Access::default();
        for root in roots {
            if root.is_absolute() {
                access.add(root);
            }
        }
        access
    }

    pub fn roots(&self) -> &[PathBuf] {
        &self.roots
    }

    /// Opens a folder and everything in it to the editor. Returns the folder
    /// as it was resolved, or nothing when it was already covered.
    pub fn grant_folder(&mut self, folder: &Path) -> Result<Option<PathBuf>> {
        let resolved = resolve(folder)?;
        Ok(self.add(resolved.clone()).then_some(resolved))
    }

    /// Opens the folder a picked file lives in, so the document can be saved
    /// and the images beside it shown. A link is followed as well: the folder
    /// of the file it points at is opened too. Returns the folders added.
    pub fn grant_file(&mut self, file: &Path) -> Result<Vec<PathBuf>> {
        let mut added = Vec::new();
        let resolved = resolve(file)?;
        let mut parents = vec![resolved.parent().map(Path::to_path_buf)];
        // The folder the link itself is in, which is where its neighbours are.
        if let Some(parent) = file.parent().filter(|parent| parent.is_absolute()) {
            parents.push(resolve(parent).ok());
        }
        for parent in parents.into_iter().flatten() {
            if self.add(parent.clone()) {
                added.push(parent);
            }
        }
        Ok(added)
    }

    /// Resolves `path` and returns it when it lies inside a granted folder.
    /// Links and `..` are resolved first, so neither leads out of one.
    pub fn check(&self, path: &Path) -> Result<PathBuf> {
        let resolved = resolve(path)?;
        if self.roots.iter().any(|root| resolved.starts_with(root)) {
            Ok(resolved)
        } else {
            Err(CoreError::NotAllowed(path.to_path_buf()))
        }
    }

    /// Checks a file or folder that is about to be renamed or removed, and
    /// returns where it is. Unlike `check`, a link at the end of `path` is not
    /// followed: the link is what gets renamed or removed, not its target.
    /// A granted folder itself is never returned, only what lies inside one.
    pub fn check_entry(&self, path: &Path) -> Result<PathBuf> {
        let denied = || CoreError::NotAllowed(path.to_path_buf());
        let Some(Component::Normal(name)) = path.components().next_back() else {
            return Err(denied());
        };
        let parent = path.parent().ok_or_else(denied)?;
        self.check(parent).map(|folder| folder.join(name)).map_err(|_| denied())
    }

    /// Adds a resolved folder, most recent last. False when an existing folder
    /// already contains it (which then counts as used again).
    fn add(&mut self, folder: PathBuf) -> bool {
        if let Some(index) = self.roots.iter().position(|root| folder.starts_with(root)) {
            let root = self.roots.remove(index);
            self.roots.push(root);
            return false;
        }
        // The new folder takes over from the ones inside it.
        self.roots.retain(|root| !root.starts_with(&folder));
        self.roots.push(folder);
        if self.roots.len() > MAX_ROOTS {
            let extra = self.roots.len() - MAX_ROOTS;
            self.roots.drain(..extra);
        }
        true
    }
}

/// The real location of `path`: links followed, `.` and `..` removed. A path
/// that does not exist yet (a file about to be created) is resolved from its
/// nearest existing folder.
pub fn resolve(path: &Path) -> Result<PathBuf> {
    if !path.is_absolute() {
        return Err(CoreError::NotAllowed(path.to_path_buf()));
    }
    let mut existing = path;
    let mut rest: Vec<&std::ffi::OsStr> = Vec::new();
    loop {
        match std::fs::canonicalize(existing) {
            Ok(mut resolved) => {
                resolved.extend(rest.iter().rev());
                return Ok(resolved);
            }
            Err(_) => {
                // Only plain names may follow the part that exists: a `..`
                // there could climb back out after the check.
                match existing.components().next_back() {
                    Some(Component::Normal(name)) => rest.push(name),
                    _ => return Err(CoreError::NotAllowed(path.to_path_buf())),
                }
                existing = existing
                    .parent()
                    .ok_or_else(|| CoreError::NotAllowed(path.to_path_buf()))?;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    fn mkdir(root: &Path, relative: &str) -> PathBuf {
        let path = root.join(relative);
        fs::create_dir_all(&path).unwrap();
        fs::canonicalize(path).unwrap()
    }

    fn denied(result: Result<PathBuf>) -> bool {
        matches!(result, Err(CoreError::NotAllowed(_)))
    }

    #[test]
    fn nothing_is_allowed_until_a_folder_is_granted() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        fs::write(notes.join("a.md"), "x").unwrap();
        let mut access = Access::default();
        assert!(denied(access.check(&notes.join("a.md"))));

        assert_eq!(access.grant_folder(&notes).unwrap(), Some(notes.clone()));
        assert_eq!(access.check(&notes.join("a.md")).unwrap(), notes.join("a.md"));
        assert_eq!(access.check(&notes).unwrap(), notes);
        assert_eq!(access.grant_folder(&notes).unwrap(), None);
    }

    #[test]
    fn allows_files_and_folders_that_do_not_exist_yet() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        let mut access = Access::default();
        access.grant_folder(&notes).unwrap();
        assert_eq!(
            access.check(&notes.join("assets/new/photo.png")).unwrap(),
            notes.join("assets/new/photo.png")
        );
    }

    #[test]
    fn stays_inside_the_folder() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        let other = mkdir(dir.path(), "notes-private");
        fs::write(other.join("secret.md"), "x").unwrap();
        let mut access = Access::default();
        access.grant_folder(&notes).unwrap();

        // A sibling whose name merely starts the same.
        assert!(denied(access.check(&other.join("secret.md"))));
        // Climbing out, through existing and through missing folders.
        assert!(denied(access.check(&notes.join("../notes-private/secret.md"))));
        assert!(denied(access.check(&notes.join("missing/../../notes-private/secret.md"))));
        assert!(denied(access.check(&notes.join("missing/../../notes-private/new.md"))));
        assert!(denied(access.check(dir.path())));
        assert!(denied(access.check(Path::new("relative/a.md"))));
        assert!(denied(access.check(Path::new(""))));
    }

    #[cfg(unix)]
    #[test]
    fn a_link_does_not_lead_out_of_the_folder() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        let outside = mkdir(dir.path(), "outside");
        fs::write(outside.join("secret.md"), "x").unwrap();
        std::os::unix::fs::symlink(&outside, notes.join("link")).unwrap();
        std::os::unix::fs::symlink(outside.join("secret.md"), notes.join("alias.md")).unwrap();
        let mut access = Access::default();
        access.grant_folder(&notes).unwrap();

        assert!(denied(access.check(&notes.join("link/secret.md"))));
        assert!(denied(access.check(&notes.join("link/new.md"))));
        assert!(denied(access.check(&notes.join("alias.md"))));
    }

    #[test]
    fn an_entry_to_rename_or_remove_lies_inside_a_folder() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        let other = mkdir(dir.path(), "other");
        fs::write(notes.join("a.md"), "x").unwrap();
        let mut access = Access::default();
        access.grant_folder(&notes).unwrap();

        assert_eq!(access.check_entry(&notes.join("a.md")).unwrap(), notes.join("a.md"));
        assert_eq!(access.check_entry(&notes.join("new.md")).unwrap(), notes.join("new.md"));
        // The granted folder itself, and anything outside it.
        assert!(denied(access.check_entry(&notes)));
        assert!(denied(access.check_entry(&other)));
        assert!(denied(access.check_entry(&notes.join("../other"))));
        assert!(denied(access.check_entry(&notes.join(".."))));
        assert!(denied(access.check_entry(Path::new("/"))));
        assert!(denied(access.check_entry(Path::new("a.md"))));
    }

    #[cfg(unix)]
    #[test]
    fn an_entry_that_is_a_link_is_not_followed() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        let outside = mkdir(dir.path(), "outside");
        fs::write(outside.join("secret.md"), "x").unwrap();
        std::os::unix::fs::symlink(outside.join("secret.md"), notes.join("alias.md")).unwrap();
        std::os::unix::fs::symlink(&outside, notes.join("link")).unwrap();
        let mut access = Access::default();
        access.grant_folder(&notes).unwrap();

        assert_eq!(access.check_entry(&notes.join("alias.md")).unwrap(), notes.join("alias.md"));
        assert_eq!(access.check_entry(&notes.join("link")).unwrap(), notes.join("link"));
        // What lies behind a linked folder is outside.
        assert!(denied(access.check_entry(&notes.join("link/secret.md"))));
    }

    #[test]
    fn picking_a_file_opens_its_folder() {
        let dir = tempdir().unwrap();
        let docs = mkdir(dir.path(), "docs");
        fs::write(docs.join("a.md"), "x").unwrap();
        let mut access = Access::default();
        assert_eq!(access.grant_file(&docs.join("a.md")).unwrap(), vec![docs.clone()]);
        assert!(access.check(&docs.join("a.md")).is_ok());
        assert!(access.check(&docs.join("assets/pic.png")).is_ok());
        assert!(denied(access.check(dir.path())));
        // A file that is about to be created by a save dialog.
        let fresh = mkdir(dir.path(), "fresh");
        assert_eq!(access.grant_file(&fresh.join("new.md")).unwrap(), vec![fresh]);
        assert!(access.grant_file(&docs.join("b.md")).unwrap().is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn picking_a_link_opens_both_folders() {
        let dir = tempdir().unwrap();
        let real = mkdir(dir.path(), "real");
        let desk = mkdir(dir.path(), "desk");
        fs::write(real.join("a.md"), "x").unwrap();
        std::os::unix::fs::symlink(real.join("a.md"), desk.join("a.md")).unwrap();
        let mut access = Access::default();
        let added = access.grant_file(&desk.join("a.md")).unwrap();
        assert_eq!(added, vec![real.clone(), desk.clone()]);
        assert_eq!(access.check(&desk.join("a.md")).unwrap(), real.join("a.md"));
    }

    #[test]
    fn a_folder_takes_over_from_the_folders_inside_it() {
        let dir = tempdir().unwrap();
        let outer = mkdir(dir.path(), "outer");
        let inner = mkdir(dir.path(), "outer/inner");
        let other = mkdir(dir.path(), "other");
        let mut access = Access::default();
        access.grant_folder(&inner).unwrap();
        access.grant_folder(&other).unwrap();
        access.grant_folder(&outer).unwrap();
        assert_eq!(access.roots(), [other.clone(), outer.clone()]);
        // Granting something already covered only marks its folder as used.
        assert_eq!(access.grant_folder(&other).unwrap(), None);
        assert_eq!(access.roots(), [outer, other]);
    }

    #[test]
    fn forgets_the_folders_used_longest_ago() {
        let dir = tempdir().unwrap();
        let mut access = Access::default();
        let folders: Vec<PathBuf> = (0..MAX_ROOTS + 2)
            .map(|index| mkdir(dir.path(), &format!("f{index}")))
            .collect();
        for folder in &folders {
            access.grant_folder(folder).unwrap();
        }
        assert_eq!(access.roots().len(), MAX_ROOTS);
        assert!(denied(access.check(&folders[0])));
        assert!(denied(access.check(&folders[1])));
        assert!(access.check(&folders[2]).is_ok());
    }

    #[test]
    fn restores_saved_folders_and_ignores_nonsense() {
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        let access = Access::from_roots([
            notes.clone(),
            PathBuf::from("relative"),
            notes.join("inner"),
        ]);
        assert_eq!(access.roots(), [notes.clone()]);
        assert_eq!(Access::from_roots(access.roots().to_vec()), access);
    }

    #[test]
    fn refuses_a_path_with_no_existing_part_to_resolve_from() {
        // `..` straight after the part that exists cannot be trusted.
        let dir = tempdir().unwrap();
        let notes = mkdir(dir.path(), "notes");
        assert!(denied(resolve(&notes.join("gone/.."))));
        assert!(resolve(&notes.join("gone")).is_ok());
    }
}
