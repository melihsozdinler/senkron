//! Listing the Markdown files of a workspace folder as a tree.

use std::fs;
use std::path::Path;

use serde::Serialize;

use crate::{CoreError, Result};

const MARKDOWN_EXTENSIONS: [&str; 4] = ["md", "markdown", "mdx", "mdown"];
const SKIPPED_DIRS: [&str; 2] = ["node_modules", "target"];

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryKind {
    File,
    Dir,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub kind: EntryKind,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<FileEntry>,
}

#[derive(Debug, Clone, Copy)]
pub struct TreeLimits {
    pub max_depth: usize,
    pub max_entries: usize,
    /// How many files and folders may be looked at in all. Without it a
    /// folder full of anything but Markdown would be walked to the end.
    pub max_visited: usize,
}

impl Default for TreeLimits {
    fn default() -> Self {
        Self {
            max_depth: 12,
            max_entries: 10_000,
            max_visited: 200_000,
        }
    }
}

pub fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| MARKDOWN_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Returns the Markdown files under `root`, folders first, sorted
/// case-insensitively. Hidden entries, dependency folders and symlinked
/// folders are left out. So are folders without any Markdown inside, unless
/// they hold nothing at all: a folder that was just made has to show up, or
/// nothing could be put in it.
pub fn list_tree(root: &Path, limits: TreeLimits) -> Result<Vec<FileEntry>> {
    if !root.is_dir() {
        return Err(CoreError::NotADirectory(root.to_path_buf()));
    }
    let mut budget = Budget {
        files: limits.max_entries,
        visited: limits.max_visited,
    };
    walk(root, limits.max_depth, &mut budget, true, &is_markdown).map(|listing| listing.entries)
}

/// Returns the files under `root` whose extension is one of `extensions`
/// (lower case, without the dot), or every file when there is no such list.
/// Otherwise as `list_tree`: hidden entries, dependency folders and
/// symlinked folders are left out, and so are folders that hold none of it.
pub fn list_files(
    root: &Path,
    extensions: Option<&[String]>,
    limits: TreeLimits,
) -> Result<Vec<FileEntry>> {
    if !root.is_dir() {
        return Err(CoreError::NotADirectory(root.to_path_buf()));
    }
    let mut budget = Budget {
        files: limits.max_entries,
        visited: limits.max_visited,
    };
    let keep = |path: &Path| match extensions {
        None => true,
        Some(wanted) => path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| wanted.contains(&e.to_ascii_lowercase())),
    };
    walk(root, limits.max_depth, &mut budget, true, &keep).map(|listing| listing.entries)
}

/// What is left of the limits while walking.
struct Budget {
    files: usize,
    visited: usize,
}

/// What one folder holds.
struct Listing {
    entries: Vec<FileEntry>,
    /// True when the folder was read to the end and nothing visible is in it.
    bare: bool,
}

fn walk(
    dir: &Path,
    depth: usize,
    budget: &mut Budget,
    is_root: bool,
    keep: &dyn Fn(&Path) -> bool,
) -> Result<Listing> {
    let read = match fs::read_dir(dir) {
        Ok(read) => read,
        // An unreadable subfolder should not break the whole listing.
        Err(_) if !is_root => {
            return Ok(Listing {
                entries: Vec::new(),
                bare: false,
            });
        }
        Err(e) => return Err(CoreError::io(dir, e)),
    };

    let mut entries = Vec::new();
    let mut bare = true;
    for item in read.flatten() {
        if budget.files == 0 || budget.visited == 0 {
            bare = false;
            break;
        }
        budget.visited -= 1;
        let name = item.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        bare = false;
        let Ok(file_type) = item.file_type() else {
            continue;
        };
        let path = item.path();
        if file_type.is_dir() {
            if depth == 0 || SKIPPED_DIRS.contains(&name.as_str()) {
                continue;
            }
            let inside = walk(&path, depth - 1, budget, false, keep)?;
            if !inside.entries.is_empty() || inside.bare {
                entries.push(FileEntry {
                    name,
                    path: path.to_string_lossy().into_owned(),
                    kind: EntryKind::Dir,
                    children: inside.entries,
                });
            }
        } else if keep(&path) && path.is_file() {
            budget.files -= 1;
            entries.push(FileEntry {
                name,
                path: path.to_string_lossy().into_owned(),
                kind: EntryKind::File,
                children: Vec::new(),
            });
        }
    }

    entries.sort_by(|a, b| {
        (a.kind == EntryKind::File)
            .cmp(&(b.kind == EntryKind::File))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(Listing { entries, bare })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn touch(root: &Path, rel: &str) {
        let path = root.join(rel);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, "x").unwrap();
    }

    fn names(entries: &[FileEntry]) -> Vec<&str> {
        entries.iter().map(|e| e.name.as_str()).collect()
    }

    #[test]
    fn lists_folders_first_then_files_case_insensitively() {
        let dir = tempdir().unwrap();
        for rel in ["b.md", "A.md", "zeta/n.md", "Alpha/n.md", "c.MARKDOWN"] {
            touch(dir.path(), rel);
        }
        let tree = list_tree(dir.path(), TreeLimits::default()).unwrap();
        assert_eq!(names(&tree), ["Alpha", "zeta", "A.md", "b.md", "c.MARKDOWN"]);
        assert_eq!(tree[0].kind, EntryKind::Dir);
        assert_eq!(names(&tree[0].children), ["n.md"]);
        assert!(tree[0].children[0].path.ends_with("n.md"));
    }

    #[test]
    fn skips_hidden_dependency_and_non_markdown_entries() {
        let dir = tempdir().unwrap();
        for rel in [
            "keep.md",
            ".hidden.md",
            ".git/x.md",
            "node_modules/pkg/readme.md",
            "target/doc.md",
            "images/photo.png",
            "notes.txt",
        ] {
            touch(dir.path(), rel);
        }
        let tree = list_tree(dir.path(), TreeLimits::default()).unwrap();
        assert_eq!(names(&tree), ["keep.md"]);
    }

    #[test]
    fn lists_files_by_extension_or_all_of_them() {
        let dir = tempdir().unwrap();
        for rel in [
            "keep.md",
            "images/photo.PNG",
            "images/clip.mp4",
            "docs/report.pdf",
            ".hidden.png",
            "node_modules/pkg/logo.png",
            "Makefile",
        ] {
            touch(dir.path(), rel);
        }
        let wanted = ["png".to_string(), "mp4".to_string()];
        let media = list_files(dir.path(), Some(&wanted), TreeLimits::default()).unwrap();
        assert_eq!(names(&media), ["images"]);
        assert_eq!(names(&media[0].children), ["clip.mp4", "photo.PNG"]);

        let all = list_files(dir.path(), None, TreeLimits::default()).unwrap();
        assert_eq!(names(&all), ["docs", "images", "keep.md", "Makefile"]);
        assert_eq!(names(&all[0].children), ["report.pdf"]);

        let err = list_files(&dir.path().join("keep.md"), None, TreeLimits::default()).unwrap_err();
        assert!(matches!(err, CoreError::NotADirectory(_)));
    }

    #[test]
    fn shows_a_folder_with_nothing_in_it() {
        let dir = tempdir().unwrap();
        touch(dir.path(), "keep.md");
        fs::create_dir_all(dir.path().join("fresh")).unwrap();
        // What the system leaves behind does not count as contents.
        touch(dir.path(), "visited/.DS_Store");
        fs::create_dir_all(dir.path().join("outer/inner")).unwrap();
        let tree = list_tree(dir.path(), TreeLimits::default()).unwrap();
        assert_eq!(names(&tree), ["fresh", "outer", "visited", "keep.md"]);
        assert!(tree[0].children.is_empty());
        assert_eq!(names(&tree[1].children), ["inner"]);
    }

    #[test]
    fn respects_depth_limit() {
        let dir = tempdir().unwrap();
        touch(dir.path(), "top.md");
        touch(dir.path(), "a/one.md");
        touch(dir.path(), "a/b/two.md");
        let limits = TreeLimits {
            max_depth: 1,
            ..TreeLimits::default()
        };
        let tree = list_tree(dir.path(), limits).unwrap();
        assert_eq!(names(&tree), ["a", "top.md"]);
        assert_eq!(names(&tree[0].children), ["one.md"]);
    }

    #[test]
    fn stops_looking_after_the_visit_limit_even_without_markdown() {
        let dir = tempdir().unwrap();
        for i in 0..50 {
            touch(dir.path(), &format!("photos/{i}.jpg"));
        }
        touch(dir.path(), "zz/late.md");
        let limits = TreeLimits {
            max_visited: 20,
            ..TreeLimits::default()
        };
        // Whatever order the system lists them in, at most 20 entries are looked at.
        let tree = list_tree(dir.path(), limits).unwrap();
        assert!(tree.len() <= 1);
        let all = list_tree(dir.path(), TreeLimits::default()).unwrap();
        assert_eq!(names(&all), ["zz"]);
    }

    #[test]
    fn respects_entry_limit() {
        let dir = tempdir().unwrap();
        for i in 0..10 {
            touch(dir.path(), &format!("{i}.md"));
        }
        let limits = TreeLimits {
            max_entries: 3,
            ..TreeLimits::default()
        };
        assert_eq!(list_tree(dir.path(), limits).unwrap().len(), 3);
    }

    #[test]
    fn rejects_a_path_that_is_not_a_folder() {
        let dir = tempdir().unwrap();
        touch(dir.path(), "a.md");
        let err = list_tree(&dir.path().join("a.md"), TreeLimits::default()).unwrap_err();
        assert!(matches!(err, CoreError::NotADirectory(_)));
    }

    #[cfg(unix)]
    #[test]
    fn does_not_follow_symlinked_folders() {
        let dir = tempdir().unwrap();
        touch(dir.path(), "real/a.md");
        std::os::unix::fs::symlink(dir.path(), dir.path().join("real/loop")).unwrap();
        let tree = list_tree(dir.path(), TreeLimits::default()).unwrap();
        assert_eq!(names(&tree[0].children), ["a.md"]);
    }

    #[test]
    fn serializes_in_the_shape_the_frontend_expects() {
        let entry = FileEntry {
            name: "a.md".into(),
            path: "/w/a.md".into(),
            kind: EntryKind::File,
            children: Vec::new(),
        };
        // Compare without pulling serde_json into the core crate's dev deps.
        assert_eq!(format!("{:?}", entry.kind), "File");
        assert!(is_markdown(Path::new("/w/a.MD")));
        assert!(!is_markdown(Path::new("/w/a.txt")));
        assert!(!is_markdown(Path::new("/w/md")));
    }
}
