pub mod commands;
pub mod error;
pub mod geometry;
pub mod imaging;
pub mod pdf;
pub mod project;
pub mod spike_pdf;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::open_image,
            commands::calculate_layout,
            pdf::export_pdf
        ])
        .run(tauri::generate_context!())
        .expect("error while running Rasterbator");
}
