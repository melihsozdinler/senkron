//! Finds the folders that cloud storage apps keep in sync on this computer.
//!
//! Senkron never talks to a cloud service itself: iCloud Drive, Google Drive,
//! Dropbox and OneDrive all mirror the user's files into ordinary folders, and
//! opening those folders is all the integration an editor needs. No account,
//! no token and no network access is involved.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Provider {
    #[serde(rename = "icloud")]
    ICloud,
    GoogleDrive,
    Dropbox,
    #[serde(rename = "onedrive")]
    OneDrive,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CloudFolder {
    pub provider: Provider,
    /// The account or organisation, when the folder name tells.
    pub account: Option<String>,
    pub path: String,
}

/// Lists the synced folders found under `home` and on `volumes` (drive roots
/// where Google Drive may be mounted). Folders that do not exist are left out.
pub fn detect(home: &Path, volumes: &[PathBuf]) -> Vec<CloudFolder> {
    let mut found = Found::default();

    // macOS, then iCloud for Windows.
    found.add(
        Provider::ICloud,
        None,
        home.join("Library/Mobile Documents/com~apple~CloudDocs"),
    );
    found.add(Provider::ICloud, None, home.join("iCloudDrive"));

    // macOS keeps every File Provider app here, one folder per account.
    for (name, path) in subfolders(&home.join("Library/CloudStorage")) {
        let (kind, account) = match name.split_once('-') {
            Some((kind, account)) => (kind, Some(account.to_string())),
            None => (name.as_str(), None),
        };
        match kind {
            "GoogleDrive" => found.add(Provider::GoogleDrive, account, my_drive(path)),
            "Dropbox" => found.add(Provider::Dropbox, account, path),
            "OneDrive" => found.add(Provider::OneDrive, account, path),
            _ => {}
        }
    }

    // Google Drive mounted as a drive (Windows, older macOS versions).
    for volume in volumes {
        found.add(Provider::GoogleDrive, None, volume.join("My Drive"));
    }
    found.add(Provider::GoogleDrive, None, home.join("Google Drive"));

    // Classic locations in the home folder; "OneDrive - Company" on Windows.
    for (name, path) in subfolders(home) {
        if name == "Dropbox" {
            found.add(Provider::Dropbox, None, path);
        } else if name == "OneDrive" {
            found.add(Provider::OneDrive, None, path);
        } else if let Some(account) = name.strip_prefix("OneDrive - ") {
            found.add(Provider::OneDrive, Some(account.to_string()), path);
        }
    }

    found.folders
}

/// The user's own files inside a Google Drive account folder. The folder name
/// follows the system language, so anything but the English name falls back
/// to the account folder, which lists it.
fn my_drive(account: PathBuf) -> PathBuf {
    let own = account.join("My Drive");
    if own.is_dir() { own } else { account }
}

/// The visible folders directly inside `dir`, sorted by name.
fn subfolders(dir: &Path) -> Vec<(String, PathBuf)> {
    let mut folders: Vec<(String, PathBuf)> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok()?;
            let path = entry.path();
            (!name.starts_with('.') && path.is_dir()).then_some((name, path))
        })
        .collect();
    folders.sort();
    folders
}

#[derive(Default)]
struct Found {
    folders: Vec<CloudFolder>,
    seen: HashSet<PathBuf>,
}

impl Found {
    /// Adds an existing folder once, however many names lead to it.
    fn add(&mut self, provider: Provider, account: Option<String>, path: PathBuf) {
        if !path.is_dir() {
            return;
        }
        let real = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
        if self.seen.insert(real) {
            self.folders.push(CloudFolder {
                provider,
                account,
                path: path.to_string_lossy().into_owned(),
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn mkdir(root: &Path, relative: &str) -> PathBuf {
        let path = root.join(relative);
        fs::create_dir_all(&path).unwrap();
        path
    }

    fn summary(folders: &[CloudFolder], root: &Path) -> Vec<(Provider, Option<String>, String)> {
        folders
            .iter()
            .map(|folder| {
                let relative = Path::new(&folder.path).strip_prefix(root).unwrap();
                (
                    folder.provider,
                    folder.account.clone(),
                    relative.to_string_lossy().replace('\\', "/"),
                )
            })
            .collect()
    }

    #[test]
    fn finds_nothing_in_an_empty_home() {
        let home = tempdir().unwrap();
        assert_eq!(detect(home.path(), &[]), vec![]);
        assert_eq!(detect(&home.path().join("missing"), &[]), vec![]);
    }

    #[test]
    fn finds_the_macos_folders_with_their_accounts() {
        let home = tempdir().unwrap();
        let root = home.path();
        mkdir(root, "Library/Mobile Documents/com~apple~CloudDocs");
        mkdir(root, "Library/CloudStorage/GoogleDrive-ada@example.com/My Drive");
        mkdir(root, "Library/CloudStorage/GoogleDrive-work@example.com/Drive'ım");
        mkdir(root, "Library/CloudStorage/Dropbox");
        mkdir(root, "Library/CloudStorage/OneDrive-Personal");
        mkdir(root, "Library/CloudStorage/Box-Box");
        mkdir(root, "Library/CloudStorage/.hidden");
        fs::write(root.join("Library/CloudStorage/OneDrive-file"), "").unwrap();

        assert_eq!(
            summary(&detect(root, &[]), root),
            vec![
                (
                    Provider::ICloud,
                    None,
                    "Library/Mobile Documents/com~apple~CloudDocs".into()
                ),
                (
                    Provider::Dropbox,
                    None,
                    "Library/CloudStorage/Dropbox".into()
                ),
                (
                    Provider::GoogleDrive,
                    Some("ada@example.com".into()),
                    "Library/CloudStorage/GoogleDrive-ada@example.com/My Drive".into()
                ),
                (
                    Provider::GoogleDrive,
                    Some("work@example.com".into()),
                    "Library/CloudStorage/GoogleDrive-work@example.com".into()
                ),
                (
                    Provider::OneDrive,
                    Some("Personal".into()),
                    "Library/CloudStorage/OneDrive-Personal".into()
                ),
            ]
        );
    }

    #[test]
    fn finds_the_windows_folders() {
        let home = tempdir().unwrap();
        let root = home.path();
        mkdir(root, "iCloudDrive");
        mkdir(root, "Dropbox");
        mkdir(root, "OneDrive");
        mkdir(root, "OneDrive - Contoso");
        mkdir(root, "Documents");
        let drive = mkdir(root, "G");
        mkdir(root, "G/My Drive");
        let empty = mkdir(root, "H");

        assert_eq!(
            summary(&detect(root, &[drive, empty]), root),
            vec![
                (Provider::ICloud, None, "iCloudDrive".into()),
                (Provider::GoogleDrive, None, "G/My Drive".into()),
                (Provider::Dropbox, None, "Dropbox".into()),
                (Provider::OneDrive, None, "OneDrive".into()),
                (
                    Provider::OneDrive,
                    Some("Contoso".into()),
                    "OneDrive - Contoso".into()
                ),
            ]
        );
    }

    #[cfg(unix)]
    #[test]
    fn lists_a_folder_once_when_a_link_also_leads_to_it() {
        let home = tempdir().unwrap();
        let root = home.path();
        let real = mkdir(root, "Library/CloudStorage/Dropbox");
        std::os::unix::fs::symlink(&real, root.join("Dropbox")).unwrap();

        assert_eq!(
            summary(&detect(root, &[]), root),
            vec![(
                Provider::Dropbox,
                None,
                "Library/CloudStorage/Dropbox".into()
            )]
        );
    }

    #[test]
    fn serializes_for_the_webview() {
        let folder = CloudFolder {
            provider: Provider::GoogleDrive,
            account: None,
            path: "/x".into(),
        };
        assert_eq!(
            serde_json::to_string(&folder).unwrap(),
            r#"{"provider":"google-drive","account":null,"path":"/x"}"#
        );
        let names: Vec<String> = [Provider::ICloud, Provider::Dropbox, Provider::OneDrive]
            .iter()
            .map(|provider| serde_json::to_string(provider).unwrap())
            .collect();
        assert_eq!(names, ["\"icloud\"", "\"dropbox\"", "\"onedrive\""]);
    }
}
