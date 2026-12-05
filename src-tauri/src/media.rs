use crate::config::StoragePaths;
use base64::Engine;
use image::imageops::FilterType;
use image::RgbaImage;
use std::fs;
use std::path::Path;

/// Saves the full-resolution PNG and a 320px thumbnail. Returns
/// (relative media path, relative thumb path) using forward slashes.
pub fn save_image(
    paths: &StoragePaths,
    hash: &str,
    rgba: &[u8],
    width: u32,
    height: u32,
) -> Result<(String, String), String> {
    let image = RgbaImage::from_raw(width, height, rgba.to_vec())
        .ok_or_else(|| "The clipboard image buffer was invalid.".to_string())?;

    let file_name = format!("{hash}.png");
    let full_path = paths.images.join(&file_name);
    image
        .save_with_format(&full_path, image::ImageFormat::Png)
        .map_err(|e| format!("Unable to save clipboard image: {e}"))?;

    let max_dim = 320u32;
    let scale = (max_dim as f32 / width.max(1) as f32)
        .min(max_dim as f32 / height.max(1) as f32)
        .min(1.0);
    let thumb_width = ((width as f32 * scale).round() as u32).max(1);
    let thumb_height = ((height as f32 * scale).round() as u32).max(1);
    let thumb = image::imageops::resize(&image, thumb_width, thumb_height, FilterType::Triangle);
    let thumb_path = paths.thumbs.join(&file_name);
    thumb
        .save_with_format(&thumb_path, image::ImageFormat::Png)
        .map_err(|e| format!("Unable to save clipboard thumbnail: {e}"))?;

    Ok((
        format!("media/images/{file_name}"),
        format!("media/thumbs/{file_name}"),
    ))
}

pub fn load_rgba(
    paths: &StoragePaths,
    relative: &str,
) -> Result<(Vec<u8>, u32, u32), String> {
    let full = paths
        .resolve(relative)
        .ok_or_else(|| "Invalid media path.".to_string())?;
    let image = image::open(&full).map_err(|e| format!("Unable to open image: {e}"))?;
    let rgba = image.to_rgba8();
    let (width, height) = rgba.dimensions();
    Ok((rgba.into_raw(), width, height))
}

pub fn data_url(paths: &StoragePaths, relative: Option<&str>) -> Option<String> {
    let rel = relative?;
    let full = paths.resolve(rel)?;
    let bytes = fs::read(full).ok()?;
    Some(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

pub fn delete_paths(paths: &StoragePaths, media: Option<&str>, thumb: Option<&str>) {
    for relative in [media, thumb].into_iter().flatten() {
        if let Some(full) = paths.resolve(relative) {
            let _ = fs::remove_file(full);
        }
    }
}

pub fn delete_relative(paths: &StoragePaths, relative: &str) {
    if let Some(full) = paths.resolve(relative) {
        let _ = fs::remove_file(full);
    }
}

pub fn relative_exists(paths: &StoragePaths, relative: Option<&str>) -> bool {
    relative
        .and_then(|rel| paths.resolve(rel))
        .map(|p| p.exists())
        .unwrap_or(false)
}

pub fn ensure_parent(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Unable to create folder {}: {e}", parent.display()))?;
    }
    Ok(())
}
