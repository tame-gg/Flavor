use crate::commands::{Result, UiError};
use tauri::{AppHandle, Manager};
#[cfg(feature = "sparkle")]
use tauri_plugin_sparkle_updater::SparkleUpdaterExt;

pub fn spawn(app: AppHandle) {
    // Publish separate channels for incompatible flavord protocols. A desktop-only
    // Sparkle update must never require upgrading the separately installed daemon.
    #[cfg(feature = "sparkle")]
    if let Some(updater) = app.sparkle_updater() {
        let arch = if cfg!(target_arch = "aarch64") {
            "arm64"
        } else {
            "x86_64"
        };
        let protocol = flavor_ipc::PROTOCOL_MAJOR;
        let url = format!("https://cdn.tame.gg/flavor-desktop/v{protocol}/{arch}/appcast.xml");
        updater
            .set_feed_url_override(Some(url))
            .expect("configure Sparkle channel");
    }
    let enabled = app
        .state::<crate::settings::Store>()
        .get()
        .settings
        .update_checks;
    if let Err(error) = set_checks(&app, enabled) {
        eprintln!("{}", error.message);
    }
}

pub fn set_checks(_app: &AppHandle, _enabled: bool) -> Result<()> {
    #[cfg(feature = "sparkle")]
    if let Some(updater) = _app.sparkle_updater() {
        updater
            .set_automatically_checks_for_updates(_enabled)
            .map_err(|e| UiError::invalid(&e.to_string()))?;
    }
    Ok(())
}

#[tauri::command]
pub fn update_pending() -> Option<String> {
    None // Sparkle handles offers in its native window.
}

#[tauri::command]
pub fn update_install(_app: AppHandle) -> Result<()> {
    #[cfg(feature = "sparkle")]
    if let Some(updater) = _app.sparkle_updater() {
        return updater
            .check_for_updates()
            .map_err(|e| UiError::invalid(&e.to_string()));
    }
    Err(UiError::invalid(
        "Updates are available in packaged builds.",
    ))
}
