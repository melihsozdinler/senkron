//! Tauri shell. Commands here only translate between the webview and
//! `senkron-core`; logic and its tests live in that crate.

use std::path::Path;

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

/// Largest file the webview may load in one piece (images embedded on export).
const MAX_BINARY_BYTES: u64 = 50 * 1024 * 1024;

#[tauri::command(async)]
fn read_binary_file(path: String) -> Result<tauri::ipc::Response, String> {
    senkron_core::files::read_bytes(Path::new(&path), MAX_BINARY_BYTES)
        .map(tauri::ipc::Response::new)
        .map_err(|e| e.to_string())
}

/// Opens the system print dialog for the window, which can also save a PDF.
#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            list_tree,
            read_text_file,
            write_text_file,
            read_binary_file,
            print_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
