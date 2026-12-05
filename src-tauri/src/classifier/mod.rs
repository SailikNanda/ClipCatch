pub mod gemini_client;
pub mod local_rules;

pub use local_rules::{classify_files, classify_image, classify_text, html_to_text, SourceInfo};
