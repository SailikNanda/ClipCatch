use crate::models::AiModelInfo;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const AI_PROVIDER: &str = "gemini";
pub const DEFAULT_AI_MODEL: &str = "gemini-3.5-flash-lite";
pub const FALLBACK_AI_MODEL: &str = "gemini-3.1-flash-lite";
const KEYRING_SERVICE: &str = "ClipVault";
const KEYRING_ACCOUNT: &str = "gemini_api_key";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppConfig {
    pub storage_root: String,
    pub onboarding_complete: bool,
    pub autostart: bool,
    pub start_minimized: bool,
    pub overlay_shortcut: String,
    pub ai_enabled: bool,
    pub ai_provider: String,
    pub ai_model: String,
    pub ai_fallback_model: String,
    pub secret_cloud_policy: String,
    pub respect_password_managers: bool,
    pub excluded_apps: Vec<String>,
    pub retention_days: Option<i64>,
    pub theme: String,
    pub capture_paused: bool,
    #[serde(default)]
    pub ai_models: Vec<AiModelInfo>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            storage_root: default_storage_root(),
            onboarding_complete: false,
            autostart: true,
            start_minimized: false,
            overlay_shortcut: "Alt+V".to_string(),
            ai_enabled: true,
            ai_provider: AI_PROVIDER.to_string(),
            ai_model: DEFAULT_AI_MODEL.to_string(),
            ai_fallback_model: FALLBACK_AI_MODEL.to_string(),
            secret_cloud_policy: "block".to_string(),
            respect_password_managers: true,
            excluded_apps: vec![
                "KeePassXC.exe".to_string(),
                "1Password.exe".to_string(),
                "Bitwarden.exe".to_string(),
                "Keeper.exe".to_string(),
                "Dashlane.exe".to_string(),
                "RoboForm.exe".to_string(),
            ],
            retention_days: None,
            theme: "dark".to_string(),
            capture_paused: false,
            ai_models: Vec::new(),
        }
    }
}

pub fn default_storage_root() -> String {
    if let Ok(custom) = std::env::var("CLIPVAULT_STORAGE_ROOT") {
        if !custom.trim().is_empty() {
            return custom;
        }
    }
    config_dir()
        .join("data")
        .to_string_lossy()
        .into_owned()
}

pub fn config_dir() -> PathBuf {
    let base = std::env::var("LOCALAPPDATA")
        .or_else(|_| std::env::var("APPDATA"))
        .unwrap_or_else(|_| ".".to_string());
    Path::new(&base).join("ClipVault")
}

pub fn config_path() -> PathBuf {
    config_dir().join("config.json")
}

pub fn load_config() -> AppConfig {
    let path = config_path();
    let existed = path.exists();
    match fs::read_to_string(&path) {
        Ok(raw) => match serde_json::from_str::<AppConfig>(&raw) {
            Ok(mut cfg) => {
                // Configs written before the storage setup screen skip it.
                if existed && !raw.contains("\"onboardingComplete\"") {
                    cfg.onboarding_complete = true;
                }
                cfg.storage_root = cfg.storage_root.trim().to_string();
                if cfg.storage_root.is_empty() {
                    cfg.storage_root = default_storage_root();
                }
                if cfg.ai_provider.is_empty() {
                    cfg.ai_provider = AI_PROVIDER.to_string();
                }
                if cfg.ai_model.is_empty() {
                    cfg.ai_model = DEFAULT_AI_MODEL.to_string();
                }
                if cfg.ai_fallback_model.is_empty() {
                    cfg.ai_fallback_model = FALLBACK_AI_MODEL.to_string();
                }
                cfg
            }
            Err(err) => {
                eprintln!("[ClipVault] Could not parse config.json: {err}. Using defaults.");
                let mut cfg = AppConfig::default();
                cfg.onboarding_complete = existed;
                cfg
            }
        },
        Err(_) => AppConfig::default(),
    }
}

pub fn save_config(config: &AppConfig) -> Result<(), String> {
    let dir = config_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("Unable to create config folder: {e}"))?;
    let path = config_path();
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Unable to serialize settings: {e}"))?;
    fs::write(&tmp, json).map_err(|e| format!("Unable to write settings: {e}"))?;
    if path.exists() {
        let _ = fs::remove_file(&path);
    }
    fs::rename(&tmp, &path).map_err(|e| format!("Unable to replace settings file: {e}"))?;
    Ok(())
}

#[derive(Debug, Clone)]
pub struct StoragePaths {
    pub root: PathBuf,
    pub images: PathBuf,
    pub thumbs: PathBuf,
    pub backups: PathBuf,
    pub db: PathBuf,
}

impl StoragePaths {
    pub fn new(root: &str) -> Result<Self, String> {
        let root_path = PathBuf::from(root.trim());
        if root_path.as_os_str().is_empty() {
            return Err("The storage folder path is empty.".to_string());
        }
        if !root_path.exists() {
            fs::create_dir_all(&root_path)
                .map_err(|e| format!("Unable to create storage folder {root}: {e}"))?;
        }
        let images = root_path.join("media").join("images");
        let thumbs = root_path.join("media").join("thumbs");
        let backups = root_path.join("backups");
        for dir in [&images, &thumbs, &backups] {
            fs::create_dir_all(dir)
                .map_err(|e| format!("Unable to create {}: {e}", dir.display()))?;
        }
        Ok(Self {
            db: root_path.join("clipvault.db"),
            root: root_path,
            images,
            thumbs,
            backups,
        })
    }

    pub fn root_string(&self) -> String {
        self.root.to_string_lossy().into_owned()
    }

    pub fn resolve(&self, relative: &str) -> Option<PathBuf> {
        let rel = Path::new(relative);
        if rel.is_absolute() {
            return None;
        }
        if rel
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir))
        {
            return None;
        }
        let full = self.root.join(rel);
        if full.starts_with(&self.root) {
            Some(full)
        } else {
            None
        }
    }
}

pub fn init_storage(root: &str) -> Result<StoragePaths, String> {
    StoragePaths::new(root)
}

pub fn migrate_storage(
    old: &StoragePaths,
    new_root: &str,
    checkpoint: impl FnOnce() -> Result<(), String>,
) -> Result<StoragePaths, String> {
    let new_paths = StoragePaths::new(new_root)?;
    if old.root == new_paths.root {
        return Ok(new_paths);
    }

    checkpoint()?;

    if old.db.exists() && !new_paths.db.exists() {
        fs::copy(&old.db, &new_paths.db)
            .map_err(|e| format!("Unable to copy database to the new folder: {e}"))?;
    }

    copy_dir_contents(&old.images, &new_paths.images)?;
    copy_dir_contents(&old.thumbs, &new_paths.thumbs)?;
    copy_dir_contents(&old.backups, &new_paths.backups)?;

    Ok(new_paths)
}

pub fn copy_dir_contents(from: &Path, to: &Path) -> Result<(), String> {
    if !from.exists() {
        return Ok(());
    }
    fs::create_dir_all(to).map_err(|e| format!("Unable to create {}: {e}", to.display()))?;
    for entry in fs::read_dir(from).map_err(|e| format!("Unable to read {}: {e}", from.display()))? {
        let entry = entry.map_err(|e| format!("Unable to read folder entry: {e}"))?;
        let source = entry.path();
        let target = to.join(entry.file_name());
        if source.is_dir() {
            copy_dir_contents(&source, &target)?;
        } else if !target.exists() {
            fs::copy(&source, &target).map_err(|e| {
                format!(
                    "Unable to copy {} to {}: {e}",
                    source.display(),
                    target.display()
                )
            })?;
        }
    }
    Ok(())
}

pub fn load_ai_key() -> Option<String> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .ok()
        .and_then(|entry| entry.get_password().ok())
        .filter(|key| !key.trim().is_empty())
}

pub fn save_ai_key(key: &str) -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .map_err(|e| format!("Windows Credential Manager unavailable: {e}"))?;
    entry
        .set_password(key.trim())
        .map_err(|e| format!("Unable to store the API key securely: {e}"))
}

pub fn delete_ai_key() -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .map_err(|e| format!("Windows Credential Manager unavailable: {e}"))?;
    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Unable to remove the stored API key: {e}")),
    }
}
