#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod events;
#[cfg(target_os = "macos")]
mod first_press;
mod settings;
mod tray;
#[cfg(not(any(feature = "mac-app-store", target_os = "macos")))]
mod updater;
#[cfg(all(target_os = "macos", not(feature = "mac-app-store")))]
#[path = "sparkle.rs"]
mod updater;

use tauri::{Manager, WindowEvent};

fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| tray::show_main(app)))
        .plugin(tauri_plugin_opener::init());
    #[cfg(all(target_os = "macos", feature = "sparkle", not(feature = "mac-app-store")))]
    let builder = builder.plugin(tauri_plugin_sparkle_updater::init());
    #[cfg(not(any(feature = "mac-app-store", target_os = "macos")))]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updater::Pending::default())
        .manage(updater::Wake::default());
    builder
        .manage(commands::Daemon::new())
        .manage(events::Watcher::default())
        .manage(settings::Store::open(settings::default_path()))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            first_press::install(app)?;
            tray::install(app)?;
            #[cfg(not(feature = "mac-app-store"))]
            updater::spawn(app.handle().clone());
            if !std::env::args().any(|a| a == "--hidden") {
                tray::show_main(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(target_os = "macos")]
            if matches!(event, WindowEvent::Destroyed) && window.label() == "main" {
                first_press::uninstall();
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let store = window.state::<settings::Store>();
                if store.get().settings.close_behavior == settings::CloseBehavior::Tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "macos")]
            first_press::drag_first_press,
            commands::get_snapshot,
            commands::add_network,
            commands::update_network,
            commands::connect_network,
            commands::disconnect_network,
            commands::enroll_network,
            commands::remove_network,
            commands::delete_network_identity,
            commands::run_diagnostics,
            commands::inspect_destination,
            commands::describe_device,
            commands::list_conflicts,
            commands::list_dns,
            commands::set_exit_node,
            commands::clear_exit_node,
            commands::list_subnet_routes,
            commands::use_subnet_routes,
            commands::get_routes,
            commands::offer_exit_node,
            commands::get_traffic_stats,
            commands::create_workspace,
            commands::update_workspace,
            commands::delete_workspace,
            commands::activate_workspace,
            commands::deactivate_workspace,
            commands::set_destination_preference,
            commands::delete_destination_preference,
            commands::open_auth_url,
            commands::get_settings,
            commands::set_settings,
            commands::app_version,
            events::watch_events,
            tray::set_tray_summary,
            #[cfg(not(feature = "mac-app-store"))]
            updater::update_pending,
            #[cfg(not(feature = "mac-app-store"))]
            updater::update_install,
        ])
        .build(tauri::generate_context!())
        .expect("build flavor desktop")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                tray::show_main(_app);
            }
        });
}
