use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipItem {
    pub id: i64,
    pub content_type: String,
    pub title: String,
    pub title_source: String,
    pub category: String,
    pub is_secret: bool,
    pub secret_type: Option<String>,
    pub source_app: Option<String>,
    pub source_window: Option<String>,
    pub source_url: Option<String>,
    pub is_pinned: bool,
    pub copy_count: i64,
    pub char_count: i64,
    pub preview: String,
    pub thumb_data_url: Option<String>,
    pub has_media: bool,
    pub tags: Vec<String>,
    pub created_at: i64,
    pub last_copied_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipDetail {
    #[serde(flatten)]
    pub clip: ClipItem,
    pub text_content: Option<String>,
    pub html_content: Option<String>,
    pub media_path: Option<String>,
    pub media_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FacetCount {
    pub name: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Facets {
    pub total: i64,
    pub pinned: i64,
    pub secrets: i64,
    pub today: i64,
    pub images: i64,
    pub code: i64,
    pub links: i64,
    pub source_apps: Vec<FacetCount>,
    pub tags: Vec<FacetCount>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AiModelInfo {
    pub id: String,
    pub display_name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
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
    pub has_ai_key: bool,
    pub ai_models: Vec<AiModelInfo>,
    pub version: String,
    pub db_path: String,
    pub config_path: String,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingsPatch {
    pub storage_root: Option<String>,
    pub autostart: Option<bool>,
    pub start_minimized: Option<bool>,
    pub overlay_shortcut: Option<String>,
    pub ai_enabled: Option<bool>,
    pub ai_model: Option<String>,
    pub ai_fallback_model: Option<String>,
    pub secret_cloud_policy: Option<String>,
    pub respect_password_managers: Option<bool>,
    pub excluded_apps: Option<Vec<String>>,
    pub retention_days: Option<i64>,
    pub theme: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupStats {
    pub clips: i64,
    pub media_files: i64,
    pub bytes: u64,
    pub path: String,
}

#[derive(Debug, Clone)]
pub struct NewClip {
    pub content_hash: String,
    pub content_type: String,
    pub text_content: Option<String>,
    pub html_content: Option<String>,
    pub media_path: Option<String>,
    pub thumb_path: Option<String>,
    pub char_count: i64,
    pub title: String,
    pub title_source: String,
    pub category: String,
    pub is_secret: bool,
    pub secret_type: Option<String>,
    pub source_app: Option<String>,
    pub source_window: Option<String>,
    pub source_url: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AiSource {
    pub id: i64,
    pub content_type: String,
    pub text_content: Option<String>,
    pub html_content: Option<String>,
    pub source_app: Option<String>,
    pub source_window: Option<String>,
    pub source_url: Option<String>,
    pub is_secret: bool,
    pub secret_type: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AiTitle {
    pub title: String,
    pub category: String,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Copy)]
pub struct UpsertResult {
    pub id: i64,
    pub inserted: bool,
    pub pinned: bool,
}
