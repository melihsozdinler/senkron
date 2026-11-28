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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            list_tree,
            read_text_file,
            write_text_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
