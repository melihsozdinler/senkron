//! Tauri shell. Commands here only translate between the webview and
//! `senkron-core`; logic and its tests live in that crate.

use std::path::{Path, PathBuf};

use senkron_core::cloud::CloudFolder;
use senkron_core::search::FileMatches;
use tauri::Manager;
use senkron_core::tree::{FileEntry, TreeLimits};

#[tauri::command(async)]
fn list_tree(root: String) -> Result<Vec<FileEntry>, String> {
    senkron_core::tree::list_tree(Path::new(&root), TreeLimits::default())
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn read_text_file(path: String) -> Result<String, String> {
    senkron_core::files::read_text(Path::new(&path)).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    senkron_core::files::write_text_atomic(Path::new(&path), &contents).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn create_folder(path: String) -> Result<(), String> {
    senkron_core::files::create_folder(Path::new(&path)).map_err(|e| e.to_string())
}

/// Largest file the webview may load in one piece (images embedded on export).
const MAX_BINARY_BYTES: u64 = 50 * 1024 * 1024;

#[tauri::command(async)]
fn read_binary_file(path: String) -> Result<tauri::ipc::Response, String> {
    senkron_core::files::read_bytes(Path::new(&path), MAX_BINARY_BYTES)
        .map(tauri::ipc::Response::new)
        .map_err(|e| e.to_string())
}

/// Stores a pasted or dropped file in `dir` without overwriting anything and
/// returns the path it was given. The data arrives base64-encoded.
#[tauri::command(async)]
fn save_asset(dir: String, name: String, data: String) -> Result<String, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|e| e.to_string())?;
    senkron_core::assets::save_unique(Path::new(&dir), &name, &bytes)
        .map(|path| path.to_string_lossy().into_owned())
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn search_folder(root: String, query: String) -> Result<Vec<FileMatches>, String> {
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

/// The iCloud Drive, Google Drive, Dropbox and OneDrive folders on this computer.
#[tauri::command(async)]
fn cloud_folders(app: tauri::AppHandle) -> Result<Vec<CloudFolder>, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    Ok(senkron_core::cloud::detect(&home, &cloud_volumes()))
}

/// Opens the system print dialog for the window, which can also save a PDF.
#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

/// The id of the Quit item that asks the window before the app goes.
#[cfg(target_os = "macos")]
const QUIT_ID: &str = "senkron-quit";

/// Replaces the standard Quit item of the macOS menu. That item terminates the
/// app without telling the window, so unsaved changes would go unasked; this
/// one closes the window instead, which runs the same check as its close button.
#[cfg(target_os = "macos")]
fn install_menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItemBuilder, MenuItemKind};

    let menu = Menu::default(app.handle())?;
    if let Some(MenuItemKind::Submenu(app_menu)) = menu.items()?.into_iter().next() {
        if let Some(MenuItemKind::Predefined(standard_quit)) = app_menu.items()?.into_iter().last()
        {
            app_menu.remove(&standard_quit)?;
        }
        let name = &app.package_info().name;
        let quit = MenuItemBuilder::with_id(QUIT_ID, format!("Quit {name}"))
            .accelerator("Cmd+Q")
            .build(app)?;
        app_menu.append(&quit)?;
    }
    app.set_menu(menu)?;

    app.on_menu_event(|handle, event| {
        if event.id().as_ref() != QUIT_ID {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|_app| {
            #[cfg(target_os = "macos")]
            install_menu(_app)?;
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            list_tree,
            read_text_file,
            write_text_file,
            read_binary_file,
            create_folder,
            save_asset,
            search_folder,
            cloud_folders,
            print_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
