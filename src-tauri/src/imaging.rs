use std::io::{BufReader, Cursor};
use std::path::Path;

use anyhow::{Context, Result};
use exif::{In, Reader, Tag};
use image::{DynamicImage, ImageReader};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExifOrientation {
    Normal = 1,
    MirrorHorizontal = 2,
    Rotate180 = 3,
    MirrorVertical = 4,
    MirrorHorizontalRotate270 = 5,
    Rotate90 = 6,
    MirrorHorizontalRotate90 = 7,
    Rotate270 = 8,
}

impl ExifOrientation {
    fn from_u32(value: u32) -> Self {
        match value {
            2 => Self::MirrorHorizontal,
            3 => Self::Rotate180,
            4 => Self::MirrorVertical,
            5 => Self::MirrorHorizontalRotate270,
            6 => Self::Rotate90,
            7 => Self::MirrorHorizontalRotate90,
            8 => Self::Rotate270,
            _ => Self::Normal,
        }
    }
}

pub fn decode_oriented(path: &Path) -> Result<DynamicImage> {
    let orientation = read_orientation(path).unwrap_or(ExifOrientation::Normal);
    let image = ImageReader::open(path)
        .with_context(|| format!("failed to open image {}", path.display()))?
        .with_guessed_format()
        .context("failed to determine image format")?
        .decode()
        .context("failed to decode image")?;
    Ok(apply_orientation(image, orientation))
}

fn read_orientation(path: &Path) -> Result<ExifOrientation> {
    let file = std::fs::File::open(path)?;
    let exif = Reader::new().read_from_container(&mut BufReader::new(file))?;
    let value = exif
        .get_field(Tag::Orientation, In::PRIMARY)
        .and_then(|field| field.value.get_uint(0))
        .unwrap_or(1);
    Ok(ExifOrientation::from_u32(value))
}

pub fn orientation_from_bytes(bytes: &[u8]) -> ExifOrientation {
    Reader::new()
        .read_from_container(&mut Cursor::new(bytes))
        .ok()
        .and_then(|exif| {
            exif.get_field(Tag::Orientation, In::PRIMARY)
                .and_then(|field| field.value.get_uint(0))
        })
        .map(ExifOrientation::from_u32)
        .unwrap_or(ExifOrientation::Normal)
}

pub fn apply_orientation(image: DynamicImage, orientation: ExifOrientation) -> DynamicImage {
    match orientation {
        ExifOrientation::Normal => image,
        ExifOrientation::MirrorHorizontal => image.fliph(),
        ExifOrientation::Rotate180 => image.rotate180(),
        ExifOrientation::MirrorVertical => image.flipv(),
        ExifOrientation::MirrorHorizontalRotate270 => image.fliph().rotate270(),
        ExifOrientation::Rotate90 => image.rotate90(),
        ExifOrientation::MirrorHorizontalRotate90 => image.fliph().rotate90(),
        ExifOrientation::Rotate270 => image.rotate270(),
    }
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use image::{DynamicImage, GenericImageView, ImageFormat, Rgb, RgbImage};
    use tempfile::NamedTempFile;

    use super::{ExifOrientation, apply_orientation, decode_oriented, orientation_from_bytes};

    fn asymmetric_image() -> DynamicImage {
        DynamicImage::ImageRgb8(RgbImage::from_fn(2, 3, |x, y| Rgb([x as u8, y as u8, 0])))
    }

    #[test]
    fn rotates_dimensions_before_layout() {
        let oriented = apply_orientation(asymmetric_image(), ExifOrientation::Rotate90);
        assert_eq!(oriented.dimensions(), (3, 2));
        assert_eq!(oriented.get_pixel(2, 0).0[..2], [0, 0]);
        assert_eq!(oriented.get_pixel(0, 0).0[..2], [0, 2]);
    }

    #[test]
    fn reads_and_applies_orientation_from_exif_jpeg() {
        let jpeg = jpeg_with_orientation(6, asymmetric_image());
        assert_eq!(orientation_from_bytes(&jpeg), ExifOrientation::Rotate90);

        let mut file = NamedTempFile::with_suffix(".jpg").unwrap();
        file.write_all(&jpeg).unwrap();
        let decoded = decode_oriented(file.path()).unwrap();
        assert_eq!(decoded.dimensions(), (3, 2));
    }

    #[test]
    fn decodes_supported_format_matrix() {
        for format in [ImageFormat::Png, ImageFormat::Jpeg, ImageFormat::WebP] {
            let suffix = format!(".{:?}", format).to_lowercase();
            let mut file = NamedTempFile::with_suffix(suffix).unwrap();
            let mut encoded = Vec::new();
            asymmetric_image()
                .write_to(&mut std::io::Cursor::new(&mut encoded), format)
                .unwrap();
            file.write_all(&encoded).unwrap();
            assert_eq!(decode_oriented(file.path()).unwrap().dimensions(), (2, 3));
        }
    }

    fn jpeg_with_orientation(orientation: u16, image: DynamicImage) -> Vec<u8> {
        let mut encoded = Vec::new();
        image
            .write_to(&mut std::io::Cursor::new(&mut encoded), ImageFormat::Jpeg)
            .unwrap();

        let mut exif = b"Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0".to_vec();
        exif.extend_from_slice(&orientation.to_le_bytes());
        exif.extend_from_slice(&[0, 0, 0, 0, 0, 0]);
        let length = u16::try_from(exif.len() + 2).unwrap().to_be_bytes();

        let mut output = vec![0xff, 0xd8, 0xff, 0xe1, length[0], length[1]];
        output.extend(exif);
        output.extend_from_slice(&encoded[2..]);
        output
    }
}
