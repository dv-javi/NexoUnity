use tauri::AppHandle;

pub async fn init(_app: AppHandle) -> anyhow::Result<()> {
    tracing::info!("Nexo Unity runtime initialized");
    Ok(())
}
