mod commands;
mod providers;
mod runtime;

use commands::pty::PtySessionsState;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tracing_subscriber::{fmt, EnvFilter};

pub fn run() {
    fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("nexo_harness=info")),
        )
        .init();

    let pty_sessions: PtySessionsState = Arc::new(Mutex::new(HashMap::new()));

    tauri::Builder::default()
        .manage(pty_sessions)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:nexo_harness.db", migrations::get())
                .build(),
        )
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(e) = runtime::init(handle).await {
                    tracing::error!("Runtime init failed: {e}");
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_info,
            commands::system::check_tool,
            commands::credentials::store_credential,
            commands::credentials::get_credential,
            commands::credentials::delete_credential,
            commands::credentials::list_credential_keys,
            commands::providers::detect_providers,
            commands::providers::get_provider_status,
            commands::pty::create_pty_session,
            commands::pty::write_pty,
            commands::pty::resize_pty,
            commands::pty::close_pty,
            commands::agents::list_provider_models,
            commands::agents::check_provider_auth,
            commands::agents::start_agent_session,
            commands::mcp::list_mcp_servers,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nexo Harness");
}

mod migrations {
    use tauri_plugin_sql::Migration;

    pub fn get() -> Vec<Migration> {
        vec![
            Migration {
                version: 1,
                description: "initial schema",
                sql: include_str!("../migrations/001_initial.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
            Migration {
                version: 2,
                description: "accounts schema",
                sql: include_str!("../migrations/002_accounts.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
            Migration {
                version: 3,
                description: "tasks queue",
                sql: include_str!("../migrations/003_tasks.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
        ]
    }
}
