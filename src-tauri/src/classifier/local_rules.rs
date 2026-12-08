use once_cell::sync::Lazy;
use regex::Regex;
use std::path::Path;
use url::Url;

#[derive(Debug, Clone)]
pub struct Classification {
    pub title: String,
    pub category: String,
    pub is_secret: bool,
    pub secret_type: Option<String>,
}

#[derive(Debug, Clone, Copy, Default)]
pub struct SourceInfo<'a> {
    pub app: Option<&'a str>,
    pub window: Option<&'a str>,
    pub url: Option<&'a str>,
}

static GEMINI_KEY: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?:^|[^A-Za-z0-9])AIzaSy[0-9A-Za-z_\-]{33}").unwrap());
static GROQ_KEY: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?:^|[^A-Za-z0-9])gsk_[A-Za-z0-9]{40,}").unwrap());
static OPENAI_KEY: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?:^|[^A-Za-z0-9])sk-(?:proj-)?[A-Za-z0-9_\-]{20,}").unwrap());
static GITHUB_TOKEN: Lazy<Regex> = Lazy::new(|| {
    Regex::new(
        r"(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{36}|ghu_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36}|ghr_[A-Za-z0-9]{36})",
    )
    .unwrap()
});
static AWS_KEY: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?:^|[^A-Z0-9])AKIA[0-9A-Z]{16}").unwrap());
static JWT_TOKEN: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"eyJ[A-Za-z0-9_\-]{8,}\.eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}").unwrap()
});
static PRIVATE_KEY: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----").unwrap());
static DB_URI: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis|mssql)://[^\s]+").unwrap()
});
static BEARER_TOKEN: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]{16,}").unwrap()
});
static STRIPE_KEY: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}").unwrap());
static SLACK_TOKEN: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"xox[baprs]-[A-Za-z0-9-]{10,}").unwrap());
static NPM_TOKEN: Lazy<Regex> = Lazy::new(|| Regex::new(r"npm_[A-Za-z0-9]{30,}").unwrap());
static GOOGLE_OAUTH: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"ya29\.[A-Za-z0-9_\-]{20,}").unwrap());
static PASSWORD_ASSIGNMENT: Lazy<Regex> = Lazy::new(|| {
    Regex::new(
        r#"(?i)["']?(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)["']?\s*[:=]\s*["']?([^\s"'<>]{8,})"#,
    )
    .unwrap()
});
static EMAIL: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$").unwrap()
});
static CLI: Lazy<Regex> = Lazy::new(|| {
    Regex::new(
        r"^(?:git|npm|pnpm|yarn|cargo|pip|pip3|docker|python|python3|node|deno|bun|uv|go|rustup|winget|choco|scoop|kubectl|aws|gcloud|az)\s+",
    )
    .unwrap()
});
static HEX_COLOR: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"^#(?:[A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$").unwrap());
static SQL: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?is)^\s*(?:SELECT|INSERT\s+INTO|UPDATE\s+\w|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|WITH\s+\w+\s+AS)\b")
        .unwrap()
});
static HTML_TAG: Lazy<Regex> = Lazy::new(|| Regex::new(r"<[^>]+>").unwrap());
static MULTISPACE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());

const BROWSER_SUFFIXES: &[&str] = &[
    " - Google Chrome",
    " — Google Chrome",
    " - Microsoft Edge",
    " — Microsoft Edge",
    " - Brave",
    " - Chromium",
    " - Mozilla Firefox",
    " — Mozilla Firefox",
    " - Visual Studio Code",
    " — Visual Studio Code",
    " - Cursor",
    " - Notepad++",
    " - Notepad",
    " - Sublime Text",
    " - IntelliJ IDEA",
];

pub fn classify_text(text: &str, source: SourceInfo<'_>) -> Classification {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Classification {
            title: "Text Clip".to_string(),
            category: "note".to_string(),
            is_secret: false,
            secret_type: None,
        };
    }

    // Secret checks must cover every retained character, not just a short
    // sample: a credential after the first 8,000 characters would otherwise be
    // stored as a normal clip and become eligible for cloud titling.
    let secret_scan = trimmed;
    let window_clean = clean_window(source.window.unwrap_or(""));
    let app = source.app.map(app_label).unwrap_or_default();
    let context_lower = format!(
        "{} {} {}",
        window_clean.to_lowercase(),
        source.url.unwrap_or("").to_lowercase(),
        app.to_lowercase()
    );

    // ---- Secrets first: strongest signal wins. ----
    if PRIVATE_KEY.is_match(secret_scan) {
        return secret("Private Key", "private_key", &context_lower, &app);
    }
    if JWT_TOKEN.is_match(secret_scan) {
        return secret("JWT Token", "jwt", &context_lower, &app);
    }
    if GEMINI_KEY.is_match(secret_scan) {
        let suffix = if mentions_any(&context_lower, &["ai studio", "aistudio", "gemini"]) {
            "Google AI Studio".to_string()
        } else {
            fallback_context(&app, &window_clean)
        };
        return Classification {
            title: with_source("Gemini API Key", &suffix),
            category: "other".to_string(),
            is_secret: true,
            secret_type: Some("gemini_api_key".to_string()),
        };
    }
    if GROQ_KEY.is_match(secret_scan) {
        let suffix = if context_lower.contains("groq") {
            "Groq Console".to_string()
        } else {
            fallback_context(&app, &window_clean)
        };
        return Classification {
            title: with_source("Groq API Key", &suffix),
            category: "other".to_string(),
            is_secret: true,
            secret_type: Some("groq_api_key".to_string()),
        };
    }
    if OPENAI_KEY.is_match(secret_scan) {
        let suffix = if mentions_any(
            &context_lower,
            &["platform.openai.com", "openai platform", "platform"],
        ) {
            "Platform".to_string()
        } else {
            fallback_context(&app, &window_clean)
        };
        return Classification {
            title: with_source("OpenAI API Key", &suffix),
            category: "other".to_string(),
            is_secret: true,
            secret_type: Some("openai_api_key".to_string()),
        };
    }
    if GITHUB_TOKEN.is_match(secret_scan) {
        let suffix = if context_lower.contains("github") {
            "GitHub".to_string()
        } else {
            fallback_context(&app, &window_clean)
        };
        return Classification {
            title: with_source("GitHub Token", &suffix),
            category: "other".to_string(),
            is_secret: true,
            secret_type: Some("github_token".to_string()),
        };
    }
    if AWS_KEY.is_match(secret_scan) {
        let suffix = if context_lower.contains("aws") {
            "AWS Console".to_string()
        } else {
            fallback_context(&app, &window_clean)
        };
        return Classification {
            title: with_source("AWS Access Key", &suffix),
            category: "other".to_string(),
            is_secret: true,
            secret_type: Some("aws_access_key".to_string()),
        };
    }
    if STRIPE_KEY.is_match(secret_scan) {
        return secret("Stripe Key", "stripe_key", &context_lower, &app);
    }
    if SLACK_TOKEN.is_match(secret_scan) {
        return secret("Slack Token", "slack_token", &context_lower, &app);
    }
    if NPM_TOKEN.is_match(secret_scan) {
        return secret("npm Token", "npm_token", &context_lower, &app);
    }
    if GOOGLE_OAUTH.is_match(secret_scan) {
        return secret("Google OAuth Token", "google_oauth_token", &context_lower, &app);
    }
    if BEARER_TOKEN.is_match(secret_scan) {
        return secret("Bearer Token", "bearer_token", &context_lower, &app);
    }
    if DB_URI.is_match(secret_scan) {
        return Classification {
            title: with_source("Database Connection URI", &fallback_context(&app, &window_clean)),
            category: "other".to_string(),
            is_secret: true,
            secret_type: Some("database_uri".to_string()),
        };
    }
    if has_literal_password(secret_scan) {
        return secret("Password", "password", &context_lower, &app);
    }

    // ---- URLs ----
    if !trimmed.contains('\n') && trimmed.len() <= 2048 {
        if let Ok(url) = Url::parse(trimmed) {
            if matches!(url.scheme(), "http" | "https") {
                let domain = url
                    .host_str()
                    .unwrap_or("")
                    .trim_start_matches("www.")
                    .to_string();
                let clean = clean_window(source.window.unwrap_or(""));
                let title = if clean.is_empty()
                    || clean.eq_ignore_ascii_case(&domain)
                    || clean.to_lowercase().contains("new tab")
                {
                    format!("{domain} Link")
                } else {
                    format!("{domain} Link — {}", truncate(&clean, 56))
                };
                return Classification {
                    title: truncate(&title, 100),
                    category: "link".to_string(),
                    is_secret: false,
                    secret_type: None,
                };
            }
        }
    }

    // ---- Email ----
    if EMAIL.is_match(trimmed) {
        return Classification {
            title: format!("Email: {}", truncate(trimmed, 70)),
            category: "contact".to_string(),
            is_secret: false,
            secret_type: None,
        };
    }

    // ---- CLI commands ----
    if trimmed.lines().count() <= 2 && CLI.is_match(trimmed) {
        let tool = trimmed.split_whitespace().next().unwrap_or("CLI");
        let tool = match tool.to_lowercase().as_str() {
            "git" => "Git".to_string(),
            "cargo" => "Cargo".to_string(),
            "docker" => "Docker".to_string(),
            "python" | "python3" => "Python".to_string(),
            "kubectl" => "kubectl".to_string(),
            "pip" | "pip3" => "pip".to_string(),
            other => other.to_string(),
        };
        return Classification {
            title: with_source(&format!("{tool} Command"), &fallback_context(&app, &window_clean)),
            category: "command".to_string(),
            is_secret: false,
            secret_type: None,
        };
    }

    // ---- JSON ----
    if (trimmed.starts_with('{') || trimmed.starts_with('['))
        && serde_json::from_str::<serde_json::Value>(trimmed).is_ok()
    {
        return Classification {
            title: with_source("JSON Snippet", &fallback_context(&app, &window_clean)),
            category: "config".to_string(),
            is_secret: false,
            secret_type: None,
        };
    }

    // ---- Hex color ----
    if HEX_COLOR.is_match(trimmed) {
        return Classification {
            title: format!("Color Hex ({})", trimmed.to_uppercase()),
            category: "note".to_string(),
            is_secret: false,
            secret_type: None,
        };
    }

    // ---- Code ----
    if let Some((language, filename)) = detect_code(trimmed, &window_clean) {
        let suffix = filename
            .filter(|f| !f.is_empty())
            .unwrap_or_else(|| fallback_context(&app, &window_clean));
        return Classification {
            title: with_source(&format!("{language} Code"), &suffix),
            category: "code".to_string(),
            is_secret: false,
            secret_type: None,
        };
    }

    // ---- Fallback text note ----
    let words = collapse_whitespace(trimmed);
    let short = words
        .split_whitespace()
        .take(8)
        .collect::<Vec<_>>()
        .join(" ");
    let short = truncate(&short, 64);
    let title = if short.is_empty() {
        "Text Clip".to_string()
    } else {
        with_source(&short, &fallback_context(&app, &window_clean))
    };
    Classification {
        title: truncate(&title, 100),
        category: "note".to_string(),
        is_secret: false,
        secret_type: None,
    }
}

pub fn classify_image(width: u32, height: u32, source: SourceInfo<'_>) -> Classification {
    let app = source.app.map(app_label).unwrap_or_default();
    let suffix = fallback_context(&app, &clean_window(source.window.unwrap_or("")));
    Classification {
        title: with_source(&format!("Image ({width}x{height})"), &suffix),
        category: "other".to_string(),
        is_secret: false,
        secret_type: None,
    }
}

pub fn classify_files(paths: &[String], source: SourceInfo<'_>) -> Classification {
    let app = source.app.map(app_label).unwrap_or_default();
    let suffix = fallback_context(&app, &clean_window(source.window.unwrap_or("")));
    let title = if paths.len() == 1 {
        let name = Path::new(&paths[0])
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "File".to_string());
        with_source(&truncate(&name, 56), &suffix)
    } else {
        with_source(&format!("{} Files", paths.len()), &suffix)
    };
    Classification {
        title: truncate(&title, 100),
        category: "other".to_string(),
        is_secret: false,
        secret_type: None,
    }
}

pub fn app_label(app: &str) -> String {
    if app.trim().is_empty() {
        return String::new();
    }
    let base = Path::new(app)
        .file_stem()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| app.to_string());
    let lower = base.to_ascii_lowercase();
    let known = match lower.as_str() {
        "chrome" => Some("Chrome"),
        "msedge" => Some("Edge"),
        "firefox" => Some("Firefox"),
        "brave" => Some("Brave"),
        "code" => Some("VS Code"),
        "cursor" => Some("Cursor"),
        "devenv" => Some("Visual Studio"),
        "notepad" => Some("Notepad"),
        "notepad++" => Some("Notepad++"),
        "explorer" => Some("Explorer"),
        "windowsterminal" | "wt" => Some("Terminal"),
        "powershell" | "pwsh" => Some("PowerShell"),
        "cmd" => Some("Command Prompt"),
        "snippingtool" | "snippingtoolapp" => Some("Snipping Tool"),
        "screenclippinghost" => Some("Screen Clip"),
        "discord" => Some("Discord"),
        "slack" => Some("Slack"),
        "figma" => Some("Figma"),
        "winword" => Some("Word"),
        "excel" => Some("Excel"),
        "powerpnt" => Some("PowerPoint"),
        "acrobat" => Some("Acrobat"),
        "obs64" => Some("OBS Studio"),
        "spotify" => Some("Spotify"),
        _ => None,
    };
    match known {
        Some(name) => name.to_string(),
        None => base
            .split(['_', '-'])
            .filter(|part| !part.is_empty())
            .map(|part| {
                let mut chars = part.chars();
                match chars.next() {
                    Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                    None => String::new(),
                }
            })
            .collect::<Vec<_>>()
            .join(" "),
    }
}

pub fn clean_window(window: &str) -> String {
    let mut value = window.trim().to_string();
    let lower = value.to_lowercase();
    for suffix in BROWSER_SUFFIXES {
        if lower.ends_with(&suffix.to_lowercase()) {
            value.truncate(value.len() - suffix.len());
            break;
        }
    }
    let value = value.trim().to_string();
    if matches!(
        value.to_lowercase().as_str(),
        "" | "program manager" | "new tab" | "untitled" | "start"
    ) {
        String::new()
    } else {
        value
    }
}

fn detect_code(text: &str, window: &str) -> Option<(String, Option<String>)> {
    let lower = text.to_lowercase();
    let filename = filename_hint(window);
    let ext_language = filename.as_deref().and_then(language_for_extension);

    if SQL.is_match(text) {
        return Some(("SQL".to_string(), filename));
    }
    if lower.starts_with("<!doctype html") || lower.starts_with("<html") {
        return Some(("HTML".to_string(), filename));
    }
    if ext_language.is_some() {
        let language = ext_language.unwrap();
        if looks_codey(text) {
            return Some((language.to_string(), filename));
        }
    }
    if text.starts_with('#') && text.contains('{') && text.contains(';') {
        return Some(("CSS".to_string(), filename));
    }
    if (lower.contains("fn ") || lower.contains("pub fn ") || lower.starts_with("use "))
        && (text.contains("->") || text.contains("{") || text.contains("::"))
    {
        return Some(("Rust".to_string(), filename));
    }
    if lower.contains("#include") || lower.contains("int main(") {
        return Some(("C++".to_string(), filename));
    }
    if lower.contains("package main") || (lower.contains("func ") && text.contains(":=")) {
        return Some(("Go".to_string(), filename));
    }
    if (lower.contains("def ") || lower.contains("async def ") || lower.contains("class "))
        && (text.contains("):") || text.contains("import "))
        || (text.contains("print(") && text.contains('\n'))
    {
        return Some(("Python".to_string(), filename));
    }
    if text.contains("interface ")
        && (text.contains('{') || text.contains("extends "))
        || (text.contains(": string") || text.contains(": number"))
            && (text.contains("const ") || text.contains("type "))
    {
        return Some(("TypeScript".to_string(), filename));
    }
    if text.contains("=>")
        || lower.contains("function ")
        || ((lower.contains("const ") || lower.contains("let ")) && text.contains(';'))
    {
        return Some(("JavaScript".to_string(), filename));
    }
    if looks_codey(text) {
        return Some(("Code".to_string(), filename));
    }
    None
}

/// Matches `password = "..."`-style assignments while ignoring templates and
/// environment lookups. This is deliberately broader than a provider regex:
/// the cost of a false positive is a local-only title, while the cost of a
/// false negative is a credential leaving the machine.
fn has_literal_password(text: &str) -> bool {
    PASSWORD_ASSIGNMENT.captures_iter(text).any(|capture| {
        capture
            .get(1)
            .map(|value| is_literal_secret(value.as_str()))
            .unwrap_or(false)
    })
}

fn is_literal_secret(value: &str) -> bool {
    let lower = value.to_ascii_lowercase();
    let placeholder_prefixes = [
        "$", "{", "<", "[", "%", "process.", "os.", "env.", "getenv", "config.", "secrets.",
        "vault.", "op://", "your_", "your-", "example", "placeholder", "changeme",
    ];
    if placeholder_prefixes
        .iter()
        .any(|prefix| lower.starts_with(prefix))
    {
        return false;
    }
    let exact = [
        "password",
        "passwd",
        "secret",
        "null",
        "none",
        "undefined",
        "true",
        "false",
    ];
    !exact.contains(&lower.as_str())
}

fn looks_codey(text: &str) -> bool {
    let lines = text.lines().count();
    let has_braces = text.matches('{').count() >= 1 && text.matches('}').count() >= 1;
    let has_semicolon_line = text.lines().any(|l| l.trim_end().ends_with(';'));
    let indented = text.lines().skip(1).any(|l| l.starts_with("  ") || l.starts_with('\t'));
    (lines >= 2 && has_braces) || (has_braces && has_semicolon_line) || (indented && has_semicolon_line)
}

fn filename_hint(window: &str) -> Option<String> {
    if window.is_empty() {
        return None;
    }
    let first = window
        .split(" - ")
        .next()
        .unwrap_or(window)
        .trim()
        .to_string();
    let lower = first.to_lowercase();
    let known = [
        ".rs", ".py", ".js", ".jsx", ".ts", ".tsx", ".go", ".sql", ".html", ".htm", ".css", ".scss",
        ".c", ".h", ".cpp", ".hpp", ".json", ".toml", ".yaml", ".yml", ".md", ".ps1", ".sh",
    ];
    if first.len() < 120 && known.iter().any(|ext| lower.ends_with(ext)) {
        Some(first)
    } else {
        None
    }
}

fn language_for_extension(file: &str) -> Option<&'static str> {
    let lower = file.to_lowercase();
    let ext = lower.rsplit('.').next().unwrap_or("");
    match ext {
        "rs" => Some("Rust"),
        "py" => Some("Python"),
        "js" | "jsx" | "mjs" | "cjs" => Some("JavaScript"),
        "ts" | "tsx" => Some("TypeScript"),
        "go" => Some("Go"),
        "sql" => Some("SQL"),
        "html" | "htm" => Some("HTML"),
        "css" | "scss" => Some("CSS"),
        "c" | "h" => Some("C"),
        "cpp" | "hpp" | "cc" => Some("C++"),
        "ps1" => Some("PowerShell"),
        "sh" => Some("Shell"),
        "json" => Some("JSON"),
        "md" => Some("Markdown"),
        _ => None,
    }
}

fn secret(
    label: &str,
    secret_type: &str,
    context_lower: &str,
    app: &str,
) -> Classification {
    let suffix = if label == "JWT Token" {
        fallback_context(app, "")
    } else if context_lower.contains("github") && label.contains("GitHub") {
        "GitHub".to_string()
    } else {
        fallback_context(app, "")
    };
    Classification {
        title: with_source(label, &suffix),
        category: "other".to_string(),
        is_secret: true,
        secret_type: Some(secret_type.to_string()),
    }
}

fn fallback_context(app: &str, clean_window: &str) -> String {
    if !app.is_empty() {
        app.to_string()
    } else {
        truncate(clean_window, 48)
    }
}

fn with_source(base: &str, source: &str) -> String {
    if source.trim().is_empty() {
        base.to_string()
    } else {
        format!("{base} — {source}")
    }
}

fn mentions_any(haystack: &str, needles: &[&str]) -> bool {
    needles.iter().any(|needle| haystack.contains(needle))
}

fn collapse_whitespace(value: &str) -> String {
    MULTISPACE.replace_all(value.trim(), " ").into_owned()
}

fn truncate(value: &str, max_chars: usize) -> String {
    let mut result = value.chars().take(max_chars).collect::<String>();
    if result.len() < value.len() && !result.ends_with('…') {
        result = result.trim_end().to_string();
        result.push('…');
    }
    result
}

/// Keeps only http(s) URLs and removes credentials, query strings and
/// fragments. Password-reset links and OAuth callbacks often carry tokens in
/// the query; source URLs are stored, exported and sent as AI context, so they
/// must not carry those tokens with them.
pub fn clean_source_url(value: &str) -> Option<String> {
    let mut url = Url::parse(value.trim()).ok()?;
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    let _ = url.set_username("");
    let _ = url.set_password(None);
    url.set_query(None);
    url.set_fragment(None);
    Some(url.to_string())
}

pub fn html_to_text(html: &str) -> String {
    let without_tags = HTML_TAG.replace_all(html, " ");
    collapse_whitespace(
        &without_tags
            .replace("&nbsp;", " ")
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\""),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn source<'a>(app: &'a str, window: &'a str) -> SourceInfo<'a> {
        SourceInfo {
            app: Some(app),
            window: Some(window),
            url: None,
        }
    }

    #[test]
    fn gemini_key_uses_ai_studio_context() {
        let key = format!("AIzaSy{}", "A".repeat(33));
        let result = classify_text(&key, source("chrome.exe", "Google AI Studio - Google Chrome"));
        assert_eq!(result.title, "Gemini API Key — Google AI Studio");
        assert!(result.is_secret);
        assert_eq!(result.secret_type.as_deref(), Some("gemini_api_key"));
    }

    #[test]
    fn groq_and_openai_keys() {
        let groq = format!("gsk_{}", "a".repeat(48));
        let result = classify_text(&groq, source("msedge.exe", "Groq Console - Microsoft Edge"));
        assert_eq!(result.title, "Groq API Key — Groq Console");
        assert!(result.is_secret);

        let openai = format!("sk-proj-{}", "A".repeat(24));
        let result = classify_text(&openai, source("chrome.exe", "API keys - Platform"));
        assert_eq!(result.title, "OpenAI API Key — Platform");
    }

    #[test]
    fn github_aws_jwt_and_db_uri() {
        let gh = format!("ghp_{}", "a".repeat(36));
        let result = classify_text(&gh, source("chrome.exe", "Settings - GitHub - Google Chrome"));
        assert_eq!(result.title, "GitHub Token — GitHub");

        let aws = format!("AKIA{}", "A".repeat(16));
        let result = classify_text(&aws, source("chrome.exe", "IAM - AWS Console"));
        assert_eq!(result.title, "AWS Access Key — AWS Console");

        let jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature";
        let result = classify_text(jwt, source("code.exe", "server.ts - api - Visual Studio Code"));
        assert!(result.is_secret);
        assert_eq!(result.secret_type.as_deref(), Some("jwt"));

        let result = classify_text(
            "postgres://user:pass@localhost:5432/app",
            source("code.exe", "config - Visual Studio Code"),
        );
        assert_eq!(result.title, "Database Connection URI — VS Code");
    }

    #[test]
    fn generic_passwords_and_provider_tokens_are_secrets() {
        let result = classify_text(
            "DB_PASSWORD=hunter2!2026",
            source("code.exe", "config - Visual Studio Code"),
        );
        assert!(result.is_secret);
        assert_eq!(result.secret_type.as_deref(), Some("password"));

        let result = classify_text(
            "Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456",
            source("code.exe", "client.ts - Visual Studio Code"),
        );
        assert_eq!(result.secret_type.as_deref(), Some("bearer_token"));

        let stripe = format!("sk_live_{}", "a".repeat(24));
        let result = classify_text(&stripe, source("chrome.exe", "Stripe Dashboard"));
        assert_eq!(result.secret_type.as_deref(), Some("stripe_key"));

        let slack = format!("xoxb-{}-{}", "1".repeat(12), "a".repeat(12));
        let result = classify_text(&slack, source("slack.exe", "Slack"));
        assert_eq!(result.secret_type.as_deref(), Some("slack_token"));
    }

    #[test]
    fn json_passwords_are_secrets() {
        let result = classify_text(
            r#"{"password": "hunter2!2026", "user": "jane"}"#,
            source("code.exe", "config.json - Visual Studio Code"),
        );
        assert!(result.is_secret);
        assert_eq!(result.secret_type.as_deref(), Some("password"));
    }

    #[test]
    fn secret_scan_covers_long_clips() {
        let text = format!("{}\npassword = hunter2!2026", "x".repeat(9_000));
        let result = classify_text(&text, source("code.exe", "config - Visual Studio Code"));
        assert!(result.is_secret);
        assert_eq!(result.secret_type.as_deref(), Some("password"));
    }

    #[test]
    fn source_urls_drop_credentials_and_query_tokens() {
        assert_eq!(
            clean_source_url("https://user:pass@example.com/article?token=secret#section")
                .as_deref(),
            Some("https://example.com/article")
        );
        assert_eq!(clean_source_url("javascript:alert(1)"), None);
    }

    #[test]
    fn password_placeholders_are_not_secrets() {
        for text in [
            "password = process.env.DB_PASSWORD",
            "password: ${DB_PASSWORD}",
            "password: <password>",
            "password = \"your_password\"",
        ] {
            let result = classify_text(text, source("code.exe", "config.ts - Visual Studio Code"));
            assert!(!result.is_secret, "{text} should not be classified as a secret");
        }
    }

    #[test]
    fn links_email_commands() {
        let result = classify_text(
            "https://www.rust-lang.org/learn",
            source("chrome.exe", "Rust Programming Language - Google Chrome"),
        );
        assert_eq!(result.category, "link");
        assert!(result.title.starts_with("rust-lang.org Link — Rust Programming Language"));

        let result = classify_text("jane.doe@example.com", source("outlook.exe", "Inbox"));
        assert_eq!(result.title, "Email: jane.doe@example.com");
        assert_eq!(result.category, "contact");

        let result = classify_text("git status --short", source("code.exe", "bash - Visual Studio Code"));
        assert_eq!(result.title, "Git Command — VS Code");
        assert_eq!(result.category, "command");
    }

    #[test]
    fn json_code_and_hex() {
        let result = classify_text(
            "{\n  \"name\": \"ClipCatch\",\n  \"version\": 1\n}",
            source("code.exe", "settings.json - clipcatch - Visual Studio Code"),
        );
        assert_eq!(result.category, "config");
        assert!(result.title.starts_with("JSON Snippet"));

        let rust = "fn main() {\n    println!(\"hello\");\n}";
        let result = classify_text(rust, source("code.exe", "main.rs - clipcatch - Visual Studio Code"));
        assert_eq!(result.category, "code");
        assert_eq!(result.title, "Rust Code — main.rs");

        let result = classify_text("#0D9488", source("figma.exe", "Colors"));
        assert_eq!(result.title, "Color Hex (#0D9488)");
    }

    #[test]
    fn fallback_uses_first_words() {
        let text = "Remember to rotate the staging credentials before the launch on Friday";
        let result = classify_text(text, source("notepad.exe", "Untitled - Notepad"));
        assert_eq!(result.category, "note");
        assert!(result.title.contains("Remember to rotate the staging"));
        assert!(result.title.ends_with("— Notepad"));
    }

    #[test]
    fn image_and_files() {
        let result = classify_image(1920, 1080, source("snippingtool.exe", "Snipping Tool"));
        assert_eq!(result.title, "Image (1920x1080) — Snipping Tool");

        let result = classify_files(
            &[r"C:\Users\me\Desktop\notes.txt".to_string()],
            source("explorer.exe", "Desktop"),
        );
        assert_eq!(result.title, "notes.txt — Explorer");
    }

    #[test]
    fn clean_window_strips_browser_suffix() {
        assert_eq!(
            clean_window("Gemini API Key - Google AI Studio - Google Chrome"),
            "Gemini API Key - Google AI Studio"
        );
    }
}
