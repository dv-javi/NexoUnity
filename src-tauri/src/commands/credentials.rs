use keyring::Entry;
use serde::Serialize;

const SERVICE: &str = "com.nexoenvironment.harness";

#[derive(Debug, Serialize)]
pub struct CredentialResult {
    pub success: bool,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct CredentialValue {
    pub value: Option<String>,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn store_credential(key: String, value: String) -> CredentialResult {
    let entry = match Entry::new(SERVICE, &key) {
        Ok(e) => e,
        Err(e) => {
            return CredentialResult {
                success: false,
                error: Some(e.to_string()),
            }
        }
    };
    match entry.set_password(&value) {
        Ok(_) => CredentialResult { success: true, error: None },
        Err(e) => CredentialResult { success: false, error: Some(e.to_string()) },
    }
}

#[tauri::command]
pub async fn get_credential(key: String) -> CredentialValue {
    let entry = match Entry::new(SERVICE, &key) {
        Ok(e) => e,
        Err(e) => return CredentialValue { value: None, error: Some(e.to_string()) },
    };
    match entry.get_password() {
        Ok(v) => CredentialValue { value: Some(v), error: None },
        Err(keyring::Error::NoEntry) => CredentialValue { value: None, error: None },
        Err(e) => CredentialValue { value: None, error: Some(e.to_string()) },
    }
}

#[tauri::command]
pub async fn delete_credential(key: String) -> CredentialResult {
    let entry = match Entry::new(SERVICE, &key) {
        Ok(e) => e,
        Err(e) => {
            return CredentialResult {
                success: false,
                error: Some(e.to_string()),
            }
        }
    };
    match entry.delete_credential() {
        Ok(_) => CredentialResult { success: true, error: None },
        Err(keyring::Error::NoEntry) => CredentialResult { success: true, error: None },
        Err(e) => CredentialResult { success: false, error: Some(e.to_string()) },
    }
}

// Returns the list of known credential keys stored in app settings (not from keychain itself)
// Keychain does not support enumeration — the app tracks keys in SQLite
#[tauri::command]
pub async fn list_credential_keys() -> Vec<String> {
    // Keys are tracked in the DB; this command exists for IPC contract completeness
    vec![]
}
