//! Tauri shell. Commands here only translate between the webview and
//! `senkron-core`; logic and its tests live in that crate.
//!
//! Every command that takes a path first checks it against the folders the
//! user has handed over (see `senkron_core::access`). Folders are only added
//! from this side: by the system dialogs below and by cloud folder detection.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use senkron_core::access::Access;
use senkron_core::assistant::Reply;
use senkron_core::cloud::CloudFolder;
use senkron_core::history::{Kind, Version};
use senkron_core::search::FileMatches;
use senkron_core::tree::{FileEntry, TreeLimits};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// The folders the window may work in, and the file they are remembered in.
struct Granted {
    access: Mutex<Access>,
    store: Option<PathBuf>,
}

impl Granted {
    /// Reads the folders granted in earlier sessions.
    fn load(app: &tauri::AppHandle) -> Self {
        let store = app
            .path()
            .app_data_dir()
            .ok()
            .map(|dir| dir.join("access.json"));
        let saved: Vec<PathBuf> = store
            .as_deref()
            .and_then(|path| std::fs::read_to_string(path).ok())
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        let access = Access::from_roots(saved);
        for root in access.roots() {
            show_assets(app, root);
        }
        Granted {
            access: Mutex::new(access),
            store,
        }
    }

    fn check(&self, path: &str) -> Result<PathBuf, String> {
        let access = self.access.lock().map_err(|e| e.to_string())?;
        access.check(Path::new(path)).map_err(|e| e.to_string())
    }

    /// For a file or folder about to be renamed or removed; see `Access::check_entry`.
    fn check_entry(&self, path: &str) -> Result<PathBuf, String> {
        let access = self.access.lock().map_err(|e| e.to_string())?;
        access.check_entry(Path::new(path)).map_err(|e| e.to_string())
    }

    /// Opens a folder the user chose, or the folder of a file they chose.
    fn grant(&self, app: &tauri::AppHandle, path: &Path, is_file: bool) -> Result<(), String> {
        let mut access = self.access.lock().map_err(|e| e.to_string())?;
        let added = if is_file {
            access.grant_file(path)
        } else {
            access.grant_folder(path).map(|root| root.into_iter().collect())
        }
        .map_err(|e| e.to_string())?;
        for root in &added {
            show_assets(app, root);
        }
        // Saved even when nothing was added: the order records what was used last.
        if let Some(store) = &self.store {
            if let Some(dir) = store.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            if let Ok(json) = serde_json::to_string(access.roots()) {
                let _ = senkron_core::files::write_text_atomic(store, &json);
            }
        }
        Ok(())
    }
}

/// Lets the window load images from a granted folder.
fn show_assets(app: &tauri::AppHandle, root: &Path) {
    let _ = app.asset_protocol_scope().allow_directory(root, true);
}

fn text_of(path: PathBuf) -> String {
    path.to_string_lossy().into_owned()
}

const MARKDOWN_EXTENSIONS: [&str; 4] = ["md", "markdown", "mdx", "mdown"];

/// Asks the user for a folder to work in.
#[tauri::command(async)]
fn pick_folder(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    granted: tauri::State<Granted>,
) -> Result<Option<String>, String> {
    let picked = app.dialog().file().set_parent(&window).blocking_pick_folder();
    let Some(path) = picked.and_then(|path| path.into_path().ok()) else {
        return Ok(None);
    };
    granted.grant(&app, &path, false)?;
    Ok(Some(text_of(path)))
}

/// Asks the user for a Markdown file to open.
#[tauri::command(async)]
fn pick_file(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    granted: tauri::State<Granted>,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter("Markdown", &MARKDOWN_EXTENSIONS)
        .blocking_pick_file();
    let Some(path) = picked.and_then(|path| path.into_path().ok()) else {
        return Ok(None);
    };
    granted.grant(&app, &path, true)?;
    Ok(Some(text_of(path)))
}

/// Asks the user where to save. `kind` is `markdown`, `html`, `text` or `docx`.
#[tauri::command(async)]
fn pick_save_path(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    granted: tauri::State<Granted>,
    name: String,
    folder: Option<String>,
    kind: String,
) -> Result<Option<String>, String> {
    let mut dialog = app.dialog().file().set_parent(&window).set_file_name(name);
    if let Some(folder) = folder {
        dialog = dialog.set_directory(folder);
    }
    dialog = match kind.as_str() {
        "html" => dialog.add_filter("HTML", &["html"]),
        "text" => dialog.add_filter("Plain text", &["txt"]),
        "docx" => dialog.add_filter("Word document", &["docx"]),
        _ => dialog.add_filter("Markdown", &MARKDOWN_EXTENSIONS),
    };
    let Some(path) = dialog.blocking_save_file().and_then(|path| path.into_path().ok()) else {
        return Ok(None);
    };
    granted.grant(&app, &path, true)?;
    Ok(Some(text_of(path)))
}

#[tauri::command(async)]
fn list_tree(root: String, granted: tauri::State<Granted>) -> Result<Vec<FileEntry>, String> {
    // The entries are named from the folder as the window knows it, not as it resolves.
    granted.check(&root)?;
    senkron_core::tree::list_tree(Path::new(&root), TreeLimits::default()).map_err(|e| e.to_string())
}

/// Lists the files with one of `extensions`, or every file without such a list.
#[tauri::command(async)]
fn list_files(
    root: String,
    extensions: Option<Vec<String>>,
    granted: tauri::State<Granted>,
) -> Result<Vec<FileEntry>, String> {
    granted.check(&root)?;
    senkron_core::tree::list_files(Path::new(&root), extensions.as_deref(), TreeLimits::default())
        .map_err(|e| e.to_string())
}

/// Shows a file in the system's file manager, selected where that is possible.
/// The file itself is never opened, so nothing in it gets to run.
#[tauri::command(async)]
fn reveal_entry(path: String, granted: tauri::State<Granted>) -> Result<(), String> {
    let path = granted.check(&path)?;
    let mut command = if cfg!(target_os = "macos") {
        let mut command = std::process::Command::new("open");
        command.arg("-R").arg(&path);
        command
    } else if cfg!(target_os = "windows") {
        let mut command = std::process::Command::new("explorer");
        command.arg(format!("/select,{}", path.display()));
        command
    } else {
        let mut command = std::process::Command::new("xdg-open");
        command.arg(path.parent().unwrap_or(&path));
        command
    };
    command
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("{}: {e}", path.display()))
}

#[tauri::command(async)]
fn read_text_file(path: String, granted: tauri::State<Granted>) -> Result<String, String> {
    let path = granted.check(&path)?;
    senkron_core::files::read_text(&path).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn write_text_file(
    path: String,
    contents: String,
    granted: tauri::State<Granted>,
) -> Result<(), String> {
    let path = granted.check(&path)?;
    senkron_core::files::write_text_atomic(&path, &contents).map_err(|e| e.to_string())
}

/// Whether a file is at `path`; a folder there does not count.
#[tauri::command(async)]
fn file_exists(path: String, granted: tauri::State<Granted>) -> Result<bool, String> {
    let path = granted.check(&path)?;
    Ok(path.is_file())
}

/// Writes a file that is not text, such as an exported Word document. The
/// data arrives base64-encoded.
#[tauri::command(async)]
fn write_binary_file(
    path: String,
    data: String,
    granted: tauri::State<Granted>,
) -> Result<(), String> {
    use base64::Engine;
    let path = granted.check(&path)?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|e| e.to_string())?;
    senkron_core::files::write_atomic(&path, &bytes).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn create_folder(path: String, granted: tauri::State<Granted>) -> Result<(), String> {
    let path = granted.check(&path)?;
    senkron_core::files::create_folder(&path).map_err(|e| e.to_string())
}

/// Creates an empty document. A name that is taken is refused.
#[tauri::command(async)]
fn create_file(path: String, granted: tauri::State<Granted>) -> Result<(), String> {
    let path = granted.check(&path)?;
    senkron_core::entries::create_file(&path).map_err(|e| e.to_string())
}

/// Renames a file or folder. A name that is taken is refused.
#[tauri::command(async)]
fn rename_entry(from: String, to: String, granted: tauri::State<Granted>) -> Result<(), String> {
    let from = granted.check_entry(&from)?;
    let to = granted.check_entry(&to)?;
    senkron_core::entries::rename(&from, &to).map_err(|e| e.to_string())
}

/// Moves a file or folder to the system's trash, where it can be restored from.
#[tauri::command(async)]
fn trash_entry(path: String, granted: tauri::State<Granted>) -> Result<(), String> {
    let path = granted.check_entry(&path)?;
    trash::delete(&path).map_err(|e| format!("{}: {e}", path.display()))
}

/// Largest file the webview may load in one piece (images embedded on export).
const MAX_BINARY_BYTES: u64 = 50 * 1024 * 1024;

#[tauri::command(async)]
fn read_binary_file(
    path: String,
    granted: tauri::State<Granted>,
) -> Result<tauri::ipc::Response, String> {
    let path = granted.check(&path)?;
    senkron_core::files::read_bytes(&path, MAX_BINARY_BYTES)
        .map(tauri::ipc::Response::new)
        .map_err(|e| e.to_string())
}

/// Stores a pasted or dropped file in `dir` without overwriting anything and
/// returns the path it was given. The data arrives base64-encoded.
#[tauri::command(async)]
fn save_asset(
    dir: String,
    name: String,
    data: String,
    granted: tauri::State<Granted>,
) -> Result<String, String> {
    use base64::Engine;
    granted.check(&dir)?;
    let dir = PathBuf::from(dir);
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|e| e.to_string())?;
    senkron_core::assets::save_unique(&dir, &name, &bytes)
        .map(text_of)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn search_folder(
    root: String,
    query: String,
    granted: tauri::State<Granted>,
) -> Result<Vec<FileMatches>, String> {
    granted.check(&root)?;
    senkron_core::search::search_folder(Path::new(&root), &query).map_err(|e| e.to_string())
}

/// Drive roots where Google Drive may be mounted.
fn cloud_volumes() -> Vec<PathBuf> {
    if cfg!(windows) {
        ('D'..='Z')
            .map(|letter| PathBuf::from(format!("{letter}:\\")))
            .collect()
    } else {
        vec![PathBuf::from("/Volumes/GoogleDrive")]
    }
}

/// The iCloud Drive, Google Drive, Dropbox and OneDrive folders on this
/// computer. They are the user's own document folders, found without the
/// window naming any path, so they are opened to the editor as they are found.
#[tauri::command(async)]
fn cloud_folders(
    app: tauri::AppHandle,
    granted: tauri::State<Granted>,
) -> Result<Vec<CloudFolder>, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    let folders = senkron_core::cloud::detect(&home, &cloud_volumes());
    for folder in &folders {
        granted.grant(&app, Path::new(&folder.path), false)?;
    }
    Ok(folders)
}

/// Where earlier versions of documents are kept: in the app's own data folder,
/// so that the folders of the documents themselves stay as they are.
struct History(Option<PathBuf>);

impl History {
    fn store(&self) -> Result<&Path, String> {
        self.0
            .as_deref()
            .ok_or_else(|| "No place to keep versions on this system".to_string())
    }
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or(0)
}

/// Keeps the text of a document as a version of it. `kept` is for text that
/// must not be thinned out: what was found on opening, or what was replaced.
#[tauri::command(async)]
fn history_save(
    path: String,
    contents: String,
    kept: bool,
    granted: tauri::State<Granted>,
    history: tauri::State<History>,
) -> Result<bool, String> {
    granted.check(&path)?;
    let kind = if kept { Kind::Kept } else { Kind::Saved };
    senkron_core::history::save(history.store()?, &path, &contents, kind, now_ms())
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn history_list(
    path: String,
    granted: tauri::State<Granted>,
    history: tauri::State<History>,
) -> Result<Vec<Version>, String> {
    granted.check(&path)?;
    Ok(senkron_core::history::list(history.store()?, &path))
}

#[tauri::command(async)]
fn history_read(
    path: String,
    id: u64,
    granted: tauri::State<Granted>,
    history: tauri::State<History>,
) -> Result<String, String> {
    granted.check(&path)?;
    senkron_core::history::read(history.store()?, &path, id).map_err(|e| e.to_string())
}

/// Takes the versions of a document along to its new path.
#[tauri::command(async)]
fn history_move(
    from: String,
    to: String,
    granted: tauri::State<Granted>,
    history: tauri::State<History>,
) -> Result<(), String> {
    granted.check(&to)?;
    senkron_core::history::rename(history.store()?, &from, &to).map_err(|e| e.to_string())
}

/// Deletes every version kept of a document.
#[tauri::command(async)]
fn history_clear(
    path: String,
    granted: tauri::State<Granted>,
    history: tauri::State<History>,
) -> Result<(), String> {
    granted.check(&path)?;
    senkron_core::history::clear(history.store()?, &path).map_err(|e| e.to_string())
}

/// The run of Claude Code that is answering, if one is.
#[derive(Default)]
struct Assistant(senkron_core::assistant::Running);

fn home_folder() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

fn assistant_program() -> Option<PathBuf> {
    let home = home_folder();
    let path = std::env::var_os("PATH");
    senkron_core::assistant::find(home.as_deref(), path.as_deref(), |candidate| {
        candidate.is_file()
    })
}

/// Where Claude Code is installed on this computer, if it is.
#[tauri::command(async)]
fn assistant_find() -> Option<String> {
    assistant_program().map(text_of)
}

/// Passes a question to Claude Code, started in `folder`, and waits for the
/// answer. It may read and change files there; see `assistant::arguments`.
#[tauri::command(async)]
fn assistant_ask(
    folder: String,
    prompt: String,
    session: Option<String>,
    granted: tauri::State<Granted>,
    assistant: tauri::State<Assistant>,
) -> Result<Reply, String> {
    let folder = granted.check(&folder)?;
    if !folder.is_dir() {
        return Err(format!("{} is not a folder", folder.display()));
    }
    let program = assistant_program().ok_or("Claude Code is not installed on this computer")?;
    let home = home_folder();
    let path = std::env::var_os("PATH");
    let search = senkron_core::assistant::search_path(&program, home.as_deref(), path.as_deref());
    senkron_core::assistant::ask(
        &program,
        &folder,
        &prompt,
        session.as_deref(),
        &search,
        &assistant.0,
    )
}

/// Stops the answer that is being waited for.
#[tauri::command]
fn assistant_stop(assistant: tauri::State<Assistant>) {
    senkron_core::assistant::stop(&assistant.0);
}

/// Opens the system print dialog for the window, which can also save a PDF.
#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

/// One entry of a menu the window asks for: an item, a separator (no id), or
/// a submenu (with entries of its own).
#[derive(serde::Deserialize)]
struct MenuEntry {
    id: String,
    label: String,
    /// The keys that choose it, as an accelerator such as `CmdOrCtrl+S`.
    keys: Option<String>,
    enabled: bool,
    items: Vec<MenuEntry>,
}

/// One menu of the menu bar. `edit`, `view` and `help` are known by id: the
/// system's own items for text, full screen and windows go with them.
#[derive(serde::Deserialize)]
struct MenuSpec {
    id: String,
    title: String,
    items: Vec<MenuEntry>,
}

/// The id of the Quit item that asks the window before the app goes.
#[cfg(target_os = "macos")]
const QUIT_ID: &str = "senkron-quit";

/// What the window is told when one of its menu items is chosen.
#[cfg(target_os = "macos")]
const MENU_EVENT: &str = "senkron-menu";

#[cfg(target_os = "macos")]
fn fill_menu(
    app: &tauri::AppHandle,
    menu: &tauri::menu::Submenu<tauri::Wry>,
    entries: &[MenuEntry],
) -> tauri::Result<()> {
    use tauri::menu::{MenuItemBuilder, PredefinedMenuItem, Submenu};

    for entry in entries {
        if !entry.items.is_empty() {
            let inner = Submenu::new(app, &entry.label, true)?;
            fill_menu(app, &inner, &entry.items)?;
            menu.append(&inner)?;
        } else if entry.id.is_empty() {
            menu.append(&PredefinedMenuItem::separator(app)?)?;
        } else {
            let mut item = MenuItemBuilder::with_id(&entry.id, &entry.label).enabled(entry.enabled);
            if let Some(keys) = &entry.keys {
                item = item.accelerator(keys);
            }
            menu.append(&item.build(app)?)?;
        }
    }
    Ok(())
}

/// The macOS menu bar: the app's own menu, then the menus the window asked
/// for, with the system's items where they belong.
///
/// Quit is not the standard item. That one terminates the app without telling
/// the window, so unsaved changes would go unasked; this one closes the window
/// instead, which runs the same check as its close button.
#[cfg(target_os = "macos")]
fn build_menu(
    app: &tauri::AppHandle,
    menus: &[MenuSpec],
) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{AboutMetadata, Menu, MenuItemBuilder, PredefinedMenuItem, Submenu};

    let info = app.package_info();
    let name = info.name.clone();
    let about = AboutMetadata {
        name: Some(name.clone()),
        version: Some(info.version.to_string()),
        ..Default::default()
    };
    let menu = Menu::new(app)?;
    let own = Submenu::new(app, &name, true)?;
    own.append(&PredefinedMenuItem::about(app, None, Some(about))?)?;
    own.append(&PredefinedMenuItem::separator(app)?)?;
    own.append(&PredefinedMenuItem::services(app, None)?)?;
    own.append(&PredefinedMenuItem::separator(app)?)?;
    own.append(&PredefinedMenuItem::hide(app, None)?)?;
    own.append(&PredefinedMenuItem::hide_others(app, None)?)?;
    own.append(&PredefinedMenuItem::separator(app)?)?;
    let quit = MenuItemBuilder::with_id(QUIT_ID, format!("Quit {name}"))
        .accelerator("Cmd+Q")
        .build(app)?;
    own.append(&quit)?;
    menu.append(&own)?;

    let window = Submenu::new(app, "Window", true)?;
    window.append(&PredefinedMenuItem::minimize(app, None)?)?;
    window.append(&PredefinedMenuItem::maximize(app, None)?)?;
    window.append(&PredefinedMenuItem::separator(app)?)?;
    window.append(&PredefinedMenuItem::close_window(app, None)?)?;
    let mut placed = false;

    for spec in menus {
        let sub = Submenu::new(app, &spec.title, true)?;
        if spec.id == "edit" {
            sub.append(&PredefinedMenuItem::undo(app, None)?)?;
            sub.append(&PredefinedMenuItem::redo(app, None)?)?;
            sub.append(&PredefinedMenuItem::separator(app)?)?;
            sub.append(&PredefinedMenuItem::cut(app, None)?)?;
            sub.append(&PredefinedMenuItem::copy(app, None)?)?;
            sub.append(&PredefinedMenuItem::paste(app, None)?)?;
            sub.append(&PredefinedMenuItem::select_all(app, None)?)?;
            if !spec.items.is_empty() {
                sub.append(&PredefinedMenuItem::separator(app)?)?;
            }
        }
        fill_menu(app, &sub, &spec.items)?;
        if spec.id == "view" {
            sub.append(&PredefinedMenuItem::separator(app)?)?;
            sub.append(&PredefinedMenuItem::fullscreen(app, None)?)?;
        }
        if spec.id == "help" {
            // By convention the Window menu sits just before Help.
            menu.append(&window)?;
            placed = true;
        }
        menu.append(&sub)?;
    }
    if !placed {
        menu.append(&window)?;
    }
    window.set_as_windows_menu_for_nsapp()?;
    Ok(menu)
}

/// Puts the menu bar up as it is before the window has said what it offers,
/// and passes on the items that are chosen from it.
#[cfg(target_os = "macos")]
fn install_menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::Emitter;

    let edit = MenuSpec {
        id: "edit".into(),
        title: "Edit".into(),
        items: Vec::new(),
    };
    app.set_menu(build_menu(app.handle(), &[edit])?)?;

    app.on_menu_event(|handle, event| {
        let id = event.id().as_ref();
        if id != QUIT_ID {
            let _ = handle.emit(MENU_EVENT, id);
            return;
        }
        let windows = handle.webview_windows();
        if windows.is_empty() {
            handle.exit(0);
        }
        for window in windows.values() {
            // Emits a close request first, which the window may refuse.
            let _ = window.close();
        }
    });
    Ok(())
}

/// Shows the window's own menus in the menu bar. Only macOS has one; elsewhere
/// the menu stays inside the window.
#[tauri::command]
fn set_menu(app: tauri::AppHandle, menus: Vec<MenuSpec>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let menu = build_menu(&app, &menus).map_err(|e| e.to_string())?;
        app.set_menu(menu).map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, menus);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let granted = Granted::load(app.handle());
            app.manage(granted);
            let versions = app.path().app_data_dir().ok().map(|dir| dir.join("history"));
            app.manage(History(versions));
            app.manage(Assistant::default());
            #[cfg(target_os = "macos")]
            install_menu(app)?;
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            pick_folder,
            pick_file,
            pick_save_path,
            list_tree,
            list_files,
            reveal_entry,
            read_text_file,
            write_text_file,
            file_exists,
            read_binary_file,
            write_binary_file,
            create_folder,
            create_file,
            rename_entry,
            trash_entry,
            save_asset,
            search_folder,
            cloud_folders,
            history_save,
            history_list,
            history_read,
            history_move,
            history_clear,
            set_menu,
            assistant_find,
            assistant_ask,
            assistant_stop,
            print_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
