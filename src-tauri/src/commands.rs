use std::io::Cursor;
use std::path::Path;

use base64::Engine;
use image::{GenericImageView, ImageFormat};
use serde::Serialize;

use crate::error::AppError;
use crate::geometry::{LayoutRequest, LayoutSummary, calculate_layout as calculate};
use crate::imaging::decode_oriented;

const MAX_FILE_BYTES: u64 = 100 * 1024 * 1024;
const MAX_DECODED_PIXELS: u64 = 100_000_000;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageMetadata {
    pub path: String,
    pub filename: String,
    pub width_px: u32,
    pub height_px: u32,
    pub format: String,
    pub file_size_bytes: u64,
    pub preview_data_url: String,
}

#[tauri::command]
pub fn open_image(path: String) -> Result<ImageMetadata, AppError> {
    let source = Path::new(&path);
    let file_metadata = std::fs::metadata(source)
        .map_err(|_| AppError::new("image-unreadable", "The selected image could not be read."))?;
    if !file_metadata.is_file() || file_metadata.len() > MAX_FILE_BYTES {
        return Err(AppError::new(
            "image-file-limit",
            "Choose an image smaller than 100 MB.",
        ));
    }

    let guessed = image::ImageReader::open(source)
        .map_err(|_| {
            AppError::new(
                "image-unreadable",
                "The selected image could not be opened.",
            )
        })?
        .with_guessed_format()
        .map_err(|_| AppError::new("image-unsupported", "Choose a PNG, JPEG, or WebP image."))?;
    let format = guessed
        .format()
        .filter(|format| {
            matches!(
                format,
                ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::WebP
            )
        })
        .ok_or_else(|| AppError::new("image-unsupported", "Choose a PNG, JPEG, or WebP image."))?;
    let (encoded_width, encoded_height) = guessed.into_dimensions().map_err(|_| {
        AppError::new(
            "image-corrupt",
            "The image is corrupt or could not be decoded.",
        )
    })?;
    if u64::from(encoded_width) * u64::from(encoded_height) > MAX_DECODED_PIXELS {
        return Err(AppError::new(
            "image-dimension-limit",
            "The decoded image is too large. Choose an image under 100 megapixels.",
        ));
    }

    let image = decode_oriented(source)
        .map_err(|_| AppError::new("image-corrupt", "The image is corrupt or unsupported."))?;
    let (width_px, height_px) = image.dimensions();
    let thumbnail = image.thumbnail(720, 720);
    let mut png = Vec::new();
    thumbnail
        .write_to(&mut Cursor::new(&mut png), ImageFormat::Png)
        .map_err(|_| AppError::new("preview-encode", "Could not prepare the image preview."))?;

    let filename = source
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("Image")
        .to_string();

    Ok(ImageMetadata {
        path,
        filename,
        width_px,
        height_px,
        format: match format {
            ImageFormat::Png => "PNG",
            ImageFormat::Jpeg => "JPEG",
            ImageFormat::WebP => "WebP",
            _ => unreachable!(),
        }
        .to_string(),
        file_size_bytes: file_metadata.len(),
        preview_data_url: format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(png)
        ),
    })
}

#[tauri::command]
pub fn calculate_layout(request: LayoutRequest) -> Result<LayoutSummary, AppError> {
    calculate(&request)
}

#[cfg(test)]
mod tests {
    use image::{DynamicImage, ImageFormat, RgbImage};
    use tempfile::NamedTempFile;

    use super::open_image;

    #[test]
    fn opens_supported_image_and_returns_oriented_preview_metadata() {
        let file = NamedTempFile::with_suffix(".png").unwrap();
        DynamicImage::ImageRgb8(RgbImage::new(12, 8))
            .save_with_format(file.path(), ImageFormat::Png)
            .unwrap();

        let metadata = open_image(file.path().to_string_lossy().into_owned()).unwrap();
        assert_eq!((metadata.width_px, metadata.height_px), (12, 8));
        assert_eq!(metadata.format, "PNG");
        assert!(
            metadata
                .preview_data_url
                .starts_with("data:image/png;base64,")
        );
    }

    #[test]
    fn rejects_non_image_input_with_a_stable_code() {
        let file = NamedTempFile::with_suffix(".txt").unwrap();
        std::fs::write(file.path(), b"not an image").unwrap();
        let error = open_image(file.path().to_string_lossy().into_owned()).unwrap_err();
        assert_eq!(error.code, "image-unsupported");
    }
}
