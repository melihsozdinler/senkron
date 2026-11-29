//! Full-text search across the Markdown files of a folder.
//!
//! Mirrors `src/lib/core/search.ts`, which the in-memory platform uses, so
//! results look the same in the app and in tests. Columns and preview
//! offsets are in UTF-16 units because that is what the editor counts in.

use std::path::Path;

use serde::Serialize;

use crate::Result;
use crate::tree::{EntryKind, FileEntry, TreeLimits, list_tree};

const MAX_MATCHES_PER_FILE: usize = 20;
const MAX_FILES: usize = 200;
const MAX_FILE_BYTES: u64 = 5 * 1024 * 1024;
const CONTEXT_BEFORE: usize = 30;
const PREVIEW_LENGTH: usize = 140;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LineMatch {
    pub line: usize,
    pub column: usize,
    pub preview: String,
    pub preview_from: usize,
    pub preview_to: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FileMatches {
    pub path: String,
    pub name: String,
    pub matches: Vec<LineMatch>,
}

/// Lower-cases one character for matching. The Turkish dotted and dotless
/// i count as a plain "i". Always one character in, one out.
fn fold(c: char) -> char {
    match c {
        'İ' | 'ı' | 'I' => 'i',
        _ => {
            let mut lower = c.to_lowercase();
            match (lower.next(), lower.next()) {
                (Some(l), None) => l,
                _ => c,
            }
        }
    }
}

fn utf16_len(chars: &[char]) -> usize {
    chars.iter().map(|c| c.len_utf16()).sum()
}

/// Finds `query` in `text`, ignoring case, at most one match per line.
pub fn search_text(text: &str, query: &str) -> Vec<LineMatch> {
    let needle: Vec<char> = query.trim().chars().map(fold).collect();
    if needle.is_empty() {
        return Vec::new();
    }
    let mut matches = Vec::new();
    // Lines and columns are counted the way the editor shows the file: without
    // a byte-order mark, and with any of the three line endings.
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let unified = text.replace("\r\n", "\n").replace('\r', "\n");
    for (index, raw) in unified.split('\n').enumerate() {
        if matches.len() >= MAX_MATCHES_PER_FILE {
            break;
        }
        let line: Vec<char> = raw.chars().collect();
        let folded: Vec<char> = line.iter().copied().map(fold).collect();
        let Some(column) = folded
            .windows(needle.len())
            .position(|window| window == needle.as_slice())
        else {
            continue;
        };
        let start = if column > CONTEXT_BEFORE {
            column - CONTEXT_BEFORE
        } else {
            0
        };
        let end = (start + PREVIEW_LENGTH).min(line.len());
        let prefix = if start > 0 { "…" } else { "" };
        let suffix = if end < line.len() { "…" } else { "" };
        let preview_from = prefix.encode_utf16().count() + utf16_len(&line[start..column]);
        matches.push(LineMatch {
            line: index + 1,
            column: utf16_len(&line[..column]),
            preview: format!(
                "{prefix}{}{suffix}",
                line[start..end].iter().collect::<String>()
            ),
            preview_from,
            preview_to: preview_from + utf16_len(&line[column..column + needle.len()]),
        });
    }
    matches
}

fn collect_files(entries: &[FileEntry], files: &mut Vec<(String, String)>) {
    for entry in entries {
        match entry.kind {
            EntryKind::File => files.push((entry.path.clone(), entry.name.clone())),
            EntryKind::Dir => collect_files(&entry.children, files),
        }
    }
}

/// Searches every Markdown file under `root`. Files that cannot be read as
/// text, or are very large, are skipped.
pub fn search_folder(root: &Path, query: &str) -> Result<Vec<FileMatches>> {
    let mut results = Vec::new();
    // Nothing to look for: do not walk the folder at all.
    if query.trim().is_empty() {
        return Ok(results);
    }
    let mut files = Vec::new();
    collect_files(&list_tree(root, TreeLimits::default())?, &mut files);

    for (path, name) in files {
        if results.len() >= MAX_FILES {
            break;
        }
        let too_large = std::fs::metadata(&path).map_or(true, |m| m.len() > MAX_FILE_BYTES);
        if too_large {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(&path) else {
            continue;
        };
        let matches = search_text(&text, query);
        if !matches.is_empty() {
            results.push(FileMatches {
                path,
                name,
                matches,
            });
        }
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    fn utf16_slice(text: &str, from: usize, to: usize) -> String {
        String::from_utf16(&text.encode_utf16().collect::<Vec<_>>()[from..to]).unwrap()
    }

    #[test]
    fn finds_one_match_per_line_with_line_and_column() {
        let matches = search_text("alpha\nbeta alpha alpha\n\ngamma", "alpha");
        let found: Vec<_> = matches.iter().map(|m| (m.line, m.column)).collect();
        assert_eq!(found, vec![(1, 0), (2, 5)]);
        assert_eq!(matches[1].preview, "beta alpha alpha");
        let m = &matches[1];
        assert_eq!(utf16_slice(&m.preview, m.preview_from, m.preview_to), "alpha");
    }

    #[test]
    fn ignores_case_including_turkish_letters() {
        assert_eq!(search_text("Go to İSTANBUL today", " istanbul ").len(), 1);
        assert_eq!(search_text("ilik su", "ILIK").len(), 1);
        assert_eq!(search_text("Hello", "HELLO")[0].column, 0);
    }

    #[test]
    fn counts_like_the_editor_for_a_byte_order_mark_and_old_mac_line_endings() {
        let marked = search_text("\u{feff}needle here", "needle");
        assert_eq!(marked[0].column, 0);
        assert_eq!(marked[0].preview, "needle here");

        let old_mac = search_text("a\rb x\rc x", "x");
        assert_eq!(
            old_mac.iter().map(|m| (m.line, m.column)).collect::<Vec<_>>(),
            [(2, 2), (3, 2)]
        );
        let mixed = search_text("a\r\nb\rc\nd x", "x");
        assert_eq!(mixed[0].line, 4);
    }

    #[test]
    fn does_not_walk_the_folder_for_an_empty_query() {
        // A folder that does not exist would be an error if it were listed.
        let missing = std::path::Path::new("/definitely/not/here");
        assert!(search_folder(missing, "  ").unwrap().is_empty());
        assert!(search_folder(missing, "x").is_err());
    }

    #[test]
    fn handles_windows_line_endings() {
        let matches = search_text("a\r\nb x\r\nc", "x");
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].line, 2);
        assert_eq!(matches[0].preview, "b x");
    }

    #[test]
    fn shortens_long_lines_around_the_match() {
        let line = format!("{} needle {}", "a".repeat(100), "b".repeat(200));
        let m = &search_text(&line, "needle")[0];
        assert_eq!(m.column, 101);
        assert!(m.preview.starts_with('…') && m.preview.ends_with('…'));
        assert!(m.preview.chars().count() < 150);
        assert_eq!(utf16_slice(&m.preview, m.preview_from, m.preview_to), "needle");
    }

    #[test]
    fn counts_columns_in_utf16_units() {
        let m = &search_text("😀 çay needle", "needle")[0];
        assert_eq!(m.column, 7);
        assert_eq!(utf16_slice(&m.preview, m.preview_from, m.preview_to), "needle");
    }

    #[test]
    fn returns_nothing_for_an_empty_query_and_caps_matches() {
        assert!(search_text("text", "  ").is_empty());
        assert!(search_text("text", "zzz").is_empty());
        assert_eq!(search_text(&"x\n".repeat(50), "x").len(), MAX_MATCHES_PER_FILE);
    }

    #[test]
    fn searches_markdown_files_in_a_folder() {
        let dir = tempdir().unwrap();
        fs::create_dir_all(dir.path().join("notes")).unwrap();
        fs::write(dir.path().join("a.md"), "nothing here").unwrap();
        fs::write(dir.path().join("notes/b.md"), "# Title\n\nfind ME here").unwrap();
        fs::write(dir.path().join("c.txt"), "find me too").unwrap();
        fs::write(dir.path().join("bin.md"), [0xff, 0xfe]).unwrap();

        let results = search_folder(dir.path(), "find me").unwrap();
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].name, "b.md");
        assert!(results[0].path.ends_with("b.md"));
        assert_eq!(results[0].matches[0].line, 3);

        assert!(search_folder(dir.path(), " ").unwrap().is_empty());
        assert!(search_folder(&dir.path().join("a.md"), "x").is_err());
    }
}
