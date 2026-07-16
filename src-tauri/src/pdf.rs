use std::io::Write;
use std::path::Path;

use image::codecs::jpeg::JpegEncoder;
use miniz_oxide::deflate::{CompressionLevel, compress_to_vec_zlib};
use pdf_writer::{Content, Filter, Finish, Name, Pdf, Rect, Ref, TextStr};
use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::geometry::{
    LayoutRequest, LayoutSummary, calculate_layout, millimeters_to_pixels, millimeters_to_points,
};
use crate::imaging::decode_oriented;
use crate::project::{GuideStyle, ProjectSettings};

const IMAGE_NAME: Name<'static> = Name(b"Tile");

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportPdfRequest {
    pub source_path: String,
    pub destination: String,
    pub settings: ProjectSettings,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub destination: String,
    pub page_count: u32,
}

#[tauri::command]
pub async fn export_pdf(request: ExportPdfRequest) -> Result<ExportResult, AppError> {
    tauri::async_runtime::spawn_blocking(move || export_pdf_to_disk(request))
        .await
        .map_err(|_| AppError::new("export-task", "The PDF export task stopped unexpectedly."))?
}

fn export_pdf_to_disk(request: ExportPdfRequest) -> Result<ExportResult, AppError> {
    let source = decode_oriented(Path::new(&request.source_path))
        .map_err(|_| AppError::new("image-corrupt", "The source image could not be decoded."))?;
    let layout = calculate_layout(&LayoutRequest {
        source_width_px: source.width(),
        source_height_px: source.height(),
        settings: request.settings.clone(),
    })?;
    let bytes = build_pdf(&source, &layout, &request.settings)?;

    let destination = Path::new(&request.destination);
    let parent = destination
        .parent()
        .ok_or_else(|| AppError::new("destination-invalid", "Choose a valid PDF destination."))?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent).map_err(|_| {
        AppError::new(
            "destination-unwritable",
            "A temporary export file could not be created at that location.",
        )
    })?;
    temporary.write_all(&bytes).map_err(|_| {
        AppError::new(
            "pdf-write",
            "The PDF could not be written. Check available disk space and permissions.",
        )
    })?;
    temporary
        .as_file()
        .sync_all()
        .map_err(|_| AppError::new("pdf-write", "The PDF could not be safely written to disk."))?;
    temporary.persist(destination).map_err(|_| {
        AppError::new(
            "destination-unwritable",
            "The completed PDF could not replace the selected destination.",
        )
    })?;

    Ok(ExportResult {
        destination: request.destination,
        page_count: layout.page_count,
    })
}

fn build_pdf(
    source: &image::DynamicImage,
    layout: &LayoutSummary,
    settings: &ProjectSettings,
) -> Result<Vec<u8>, AppError> {
    let mut pdf = Pdf::new();
    let catalog_id = Ref::new(1);
    let pages_id = Ref::new(2);
    let info_id = Ref::new(3);
    let page_count = i32::try_from(layout.page_count)
        .map_err(|_| AppError::new("page-limit", "The PDF has too many pages."))?;
    let page_ids: Vec<_> = (0..page_count)
        .map(|index| Ref::new(4 + index * 3))
        .collect();

    pdf.catalog(catalog_id).pages(pages_id);
    pdf.pages(pages_id)
        .kids(page_ids.iter().copied())
        .count(page_count);
    pdf.document_info(info_id)
        .title(TextStr("Rasterbator mosaic"))
        .creator(TextStr("Rasterbator"));

    let page_width_pt = millimeters_to_points(layout.paper_width_mm) as f32;
    let page_height_pt = millimeters_to_points(layout.paper_height_mm) as f32;
    let (dpi, jpeg_quality) = compression_profile(settings);

    for page in &layout.pages {
        let index = i32::try_from(page.index)
            .map_err(|_| AppError::new("page-limit", "The PDF has too many pages."))?;
        let page_id = Ref::new(4 + index * 3);
        let image_id = Ref::new(5 + index * 3);
        let content_id = Ref::new(6 + index * 3);
        let rendered = render_tile(source, page, dpi);

        let mut pdf_page = pdf.page(page_id);
        pdf_page
            .parent(pages_id)
            .media_box(Rect::new(0.0, 0.0, page_width_pt, page_height_pt))
            .contents(content_id);
        if rendered.is_some() {
            pdf_page.resources().x_objects().pair(IMAGE_NAME, image_id);
        }
        pdf_page.finish();

        let mut content = Content::new();
        if let Some((raster, destination)) = rendered {
            let mut encoded = Vec::new();
            JpegEncoder::new_with_quality(&mut encoded, jpeg_quality)
                .encode_image(&raster)
                .map_err(|_| AppError::new("image-encode", "A PDF tile could not be encoded."))?;
            let mut image = pdf.image_xobject(image_id, &encoded);
            image
                .width(i32::try_from(raster.width()).unwrap_or(i32::MAX))
                .height(i32::try_from(raster.height()).unwrap_or(i32::MAX))
                .bits_per_component(8);
            image.color_space().device_rgb();
            image.filter(Filter::DctDecode);
            image.finish();

            let width_pt = millimeters_to_points(destination.width) as f32;
            let height_pt = millimeters_to_points(destination.height) as f32;
            let x_pt = millimeters_to_points(destination.x) as f32;
            let y_pt =
                page_height_pt - millimeters_to_points(destination.y + destination.height) as f32;
            content.save_state();
            content.transform([width_pt, 0.0, 0.0, height_pt, x_pt, y_pt]);
            content.x_object(IMAGE_NAME);
            content.restore_state();
        }
        add_cutting_guides(&mut content, layout, settings);
        let content_bytes = content.finish();
        if settings.print.compression {
            let compressed =
                compress_to_vec_zlib(&content_bytes, CompressionLevel::DefaultLevel as u8);
            pdf.stream(content_id, &compressed)
                .filter(Filter::FlateDecode);
        } else {
            pdf.stream(content_id, &content_bytes);
        }
    }

    Ok(pdf.finish())
}

fn compression_profile(settings: &ProjectSettings) -> (u16, u8) {
    if settings.print.compression {
        (settings.print.output_dpi.min(150), 60)
    } else {
        (settings.print.output_dpi, 92)
    }
}

fn render_tile(
    source: &image::DynamicImage,
    page: &crate::geometry::PageLayout,
    dpi: u16,
) -> Option<(image::RgbImage, crate::geometry::RectMm)> {
    let (Some(source_crop), Some(destination)) = (page.source_crop_px, page.image_rect_on_page)
    else {
        return None;
    };

    let left = source_crop.x.floor().max(0.0) as u32;
    let top = source_crop.y.floor().max(0.0) as u32;
    let right = (source_crop.x + source_crop.width)
        .ceil()
        .min(f64::from(source.width())) as u32;
    let bottom = (source_crop.y + source_crop.height)
        .ceil()
        .min(f64::from(source.height())) as u32;
    if right <= left || bottom <= top {
        return None;
    }

    let crop = source
        .crop_imm(left, top, right - left, bottom - top)
        .to_rgb8();
    let destination_width = millimeters_to_pixels(destination.width, dpi).max(1);
    let destination_height = millimeters_to_pixels(destination.height, dpi).max(1);
    let resized = image::imageops::resize(
        &crop,
        destination_width,
        destination_height,
        image::imageops::FilterType::CatmullRom,
    );
    Some((resized, destination))
}

fn add_cutting_guides(content: &mut Content, layout: &LayoutSummary, settings: &ProjectSettings) {
    if !settings.print.cutting_lines.enabled {
        return;
    }
    let margin = millimeters_to_points(settings.print.cutting_margin_mm) as f32;
    let right =
        millimeters_to_points(layout.paper_width_mm - settings.print.cutting_margin_mm) as f32;
    let top =
        millimeters_to_points(layout.paper_height_mm - settings.print.cutting_margin_mm) as f32;
    let (red, green, blue) = parse_color(&settings.print.cutting_lines.color);
    content.set_stroke_rgb(red, green, blue);
    content.set_line_width(settings.print.cutting_lines.width_pt as f32);

    match settings.print.cutting_lines.style {
        GuideStyle::FullBorder => {
            content.move_to(margin, margin);
            content.line_to(right, margin);
            content.line_to(right, top);
            content.line_to(margin, top);
            content.close_and_stroke();
        }
        GuideStyle::CornerMarks => {
            let mark = millimeters_to_points(5.0) as f32;
            for (x, y, dx, dy) in [
                (margin, margin, -mark, -mark),
                (right, margin, mark, -mark),
                (right, top, mark, mark),
                (margin, top, -mark, mark),
            ] {
                content.move_to(x, y);
                content.line_to(x + dx, y);
                content.move_to(x, y);
                content.line_to(x, y + dy);
            }
            content.stroke();
        }
    }
}

fn parse_color(value: &str) -> (f32, f32, f32) {
    let channel = |range| {
        u8::from_str_radix(&value[range], 16)
            .map(|value| f32::from(value) / 255.0)
            .unwrap_or(0.15)
    };
    (channel(1..3), channel(3..5), channel(5..7))
}

#[cfg(test)]
mod tests {
    use image::{DynamicImage, RgbImage};
    use lopdf::Document;
    use tempfile::tempdir;

    use super::{ExportPdfRequest, build_pdf, compression_profile, export_pdf_to_disk};
    use crate::geometry::{LayoutRequest, calculate_layout};
    use crate::project::{Orientation, PosterSettings, ProjectSettings};

    #[test]
    fn compression_profile_caps_dpi_and_reduces_jpeg_quality() {
        let mut settings = ProjectSettings::default();
        settings.print.output_dpi = 300;
        assert_eq!(compression_profile(&settings), (300, 92));
        settings.print.compression = true;
        assert_eq!(compression_profile(&settings), (150, 60));
    }

    #[test]
    #[ignore = "manual performance benchmark"]
    fn benchmarks_tall_eighteen_page_export() {
        let source = DynamicImage::ImageRgb8(RgbImage::from_fn(2_896, 8_688, |x, y| {
            image::Rgb([
                ((x * 255) / 2_896) as u8,
                ((y * 255) / 8_688) as u8,
                ((x + y) % 255) as u8,
            ])
        }));
        let settings = ProjectSettings {
            orientation: Orientation::Landscape,
            poster: PosterSettings {
                width_pages: 2.0,
                ..ProjectSettings::default().poster
            },
            ..ProjectSettings::default()
        };
        let layout = calculate_layout(&LayoutRequest {
            source_width_px: source.width(),
            source_height_px: source.height(),
            settings: settings.clone(),
        })
        .unwrap();
        assert_eq!(layout.page_count, 18);

        let started = std::time::Instant::now();
        let bytes = build_pdf(&source, &layout, &settings).unwrap();
        println!(
            "18 pages at 150 DPI: {:.2?}, {:.1} MB",
            started.elapsed(),
            bytes.len() as f64 / 1_000_000.0
        );
        assert!(!bytes.is_empty());
    }

    #[test]
    fn exports_parseable_a4_pdf_atomically() {
        let directory = tempdir().unwrap();
        let source = directory.path().join("source.png");
        let destination = directory.path().join("mosaic.pdf");
        DynamicImage::ImageRgb8(RgbImage::from_fn(120, 360, |x, y| {
            image::Rgb([(x * 2) as u8, y as u8, 120])
        }))
        .save(&source)
        .unwrap();
        let mut settings = ProjectSettings::default();
        settings.poster.width_pages = 0.25;
        settings.print.output_dpi = 300;
        settings.print.compression = true;

        let result = export_pdf_to_disk(ExportPdfRequest {
            source_path: source.to_string_lossy().into_owned(),
            destination: destination.to_string_lossy().into_owned(),
            settings,
        })
        .unwrap();

        assert_eq!(result.page_count, 1);
        let document = Document::load(&destination).unwrap();
        let pages = document.get_pages();
        assert_eq!(pages.len(), 1);
        assert!(
            !document
                .get_page_content(*pages.values().next().unwrap())
                .unwrap()
                .is_empty()
        );
        assert!(!directory.path().read_dir().unwrap().any(|entry| {
            entry
                .unwrap()
                .path()
                .extension()
                .is_some_and(|ext| ext == "tmp")
        }));
    }
}
