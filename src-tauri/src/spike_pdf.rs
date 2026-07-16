use std::path::Path;
use std::time::{Duration, Instant};

use anyhow::{Context, Result, bail};
use miniz_oxide::deflate::{CompressionLevel, compress_to_vec_zlib};
use pdf_writer::{Content, Filter, Finish, Name, Pdf, Rect, Ref, TextStr};

pub const A4_WIDTH_MM: f32 = 210.0;
pub const A4_HEIGHT_MM: f32 = 297.0;
pub const MARGIN_MM: f32 = 10.0;
pub const GUIDE_WIDTH_PT: f32 = 0.25;
const MM_TO_PT: f32 = 72.0 / 25.4;
const IMAGE_NAME: Name<'static> = Name(b"Tile");

#[derive(Debug)]
pub struct SpikeOutput {
    pub bytes: Vec<u8>,
    pub render_time: Duration,
}

pub fn run_spike(output_dir: &Path, dpi: u16) -> Result<()> {
    if !matches!(dpi, 150 | 300) {
        bail!("technical spike DPI must be 150 or 300");
    }
    std::fs::create_dir_all(output_dir)
        .with_context(|| format!("failed to create {}", output_dir.display()))?;

    for (name, columns, rows) in [
        ("one-page", 1, 1),
        ("four-page", 2, 2),
        ("benchmark-nine-page", 3, 3),
    ] {
        let started = Instant::now();
        let output = generate_mosaic(columns, rows, dpi);
        let elapsed = started.elapsed();
        let destination = output_dir.join(format!("{name}-{dpi}dpi.pdf"));
        std::fs::write(&destination, output.bytes)
            .with_context(|| format!("failed to write {}", destination.display()))?;
        println!(
            "{}: rendered tiles in {:.2?}, complete PDF in {:.2?}",
            destination.display(),
            output.render_time,
            elapsed
        );
    }
    Ok(())
}

pub fn generate_mosaic(columns: u16, rows: u16, dpi: u16) -> SpikeOutput {
    let mut pdf = Pdf::new();
    let catalog_id = Ref::new(1);
    let pages_id = Ref::new(2);
    let info_id = Ref::new(3);
    let page_count = i32::from(columns) * i32::from(rows);
    let page_ids: Vec<_> = (0..page_count)
        .map(|index| Ref::new(4 + index * 3))
        .collect();

    pdf.catalog(catalog_id).pages(pages_id);
    pdf.pages(pages_id)
        .kids(page_ids.iter().copied())
        .count(page_count);
    pdf.document_info(info_id)
        .title(TextStr("Rasterbator dimensional technical spike"))
        .creator(TextStr("Rasterbator"));

    let page_width_pt = A4_WIDTH_MM * MM_TO_PT;
    let page_height_pt = A4_HEIGHT_MM * MM_TO_PT;
    let tile_width_pt = (A4_WIDTH_MM - 2.0 * MARGIN_MM) * MM_TO_PT;
    let tile_height_pt = (A4_HEIGHT_MM - 2.0 * MARGIN_MM) * MM_TO_PT;
    let margin_pt = MARGIN_MM * MM_TO_PT;
    let mut render_time = Duration::ZERO;

    for row in 0..rows {
        for column in 0..columns {
            let index = i32::from(row) * i32::from(columns) + i32::from(column);
            let page_id = Ref::new(4 + index * 3);
            let image_id = Ref::new(5 + index * 3);
            let content_id = Ref::new(6 + index * 3);

            let started = Instant::now();
            let tile = render_test_tile(column, row, columns, rows, dpi);
            render_time += started.elapsed();
            let encoded = compress_to_vec_zlib(&tile.pixels, CompressionLevel::DefaultLevel as u8);

            let mut page = pdf.page(page_id);
            page.parent(pages_id)
                .media_box(Rect::new(0.0, 0.0, page_width_pt, page_height_pt))
                .contents(content_id);
            page.resources().x_objects().pair(IMAGE_NAME, image_id);
            page.finish();

            let mut image = pdf.image_xobject(image_id, &encoded);
            image
                .width(tile.width)
                .height(tile.height)
                .bits_per_component(8);
            image.color_space().device_rgb();
            image.filter(Filter::FlateDecode);
            image.finish();

            let mut content = Content::new();
            content.save_state();
            content.transform([
                tile_width_pt,
                0.0,
                0.0,
                tile_height_pt,
                margin_pt,
                margin_pt,
            ]);
            content.x_object(IMAGE_NAME);
            content.restore_state();
            add_cutting_guides(&mut content);
            pdf.stream(content_id, &content.finish());
        }
    }

    SpikeOutput {
        bytes: pdf.finish(),
        render_time,
    }
}

struct RasterTile {
    pixels: Vec<u8>,
    width: i32,
    height: i32,
}

fn render_test_tile(column: u16, row: u16, columns: u16, rows: u16, dpi: u16) -> RasterTile {
    let tile_width_mm = A4_WIDTH_MM - 2.0 * MARGIN_MM;
    let tile_height_mm = A4_HEIGHT_MM - 2.0 * MARGIN_MM;
    let width = (tile_width_mm * f32::from(dpi) / 25.4).round() as usize;
    let height = (tile_height_mm * f32::from(dpi) / 25.4).round() as usize;
    let poster_width = width * usize::from(columns);
    let poster_height = height * usize::from(rows);
    let offset_x = width * usize::from(column);
    let offset_y = height * usize::from(row);
    let mut pixels = Vec::with_capacity(width * height * 3);

    for y in 0..height {
        for x in 0..width {
            let global_x = offset_x + x;
            let global_y = offset_y + y;
            let checker = ((global_x / 96) + (global_y / 96)) % 2 == 0;
            let seam_cross = global_x.abs_diff(poster_width / 2) < 10
                || global_y.abs_diff(poster_height / 2) < 10;
            let red = ((global_x * 255) / poster_width.max(1)) as u8;
            let green = ((global_y * 255) / poster_height.max(1)) as u8;
            let blue = if seam_cross {
                15
            } else if checker {
                210
            } else {
                120
            };
            pixels.extend_from_slice(&[red, green, blue]);
        }
    }

    RasterTile {
        pixels,
        width: i32::try_from(width).expect("spike tile width fits i32"),
        height: i32::try_from(height).expect("spike tile height fits i32"),
    }
}

fn add_cutting_guides(content: &mut Content) {
    let left = MARGIN_MM * MM_TO_PT;
    let right = (A4_WIDTH_MM - MARGIN_MM) * MM_TO_PT;
    let bottom = MARGIN_MM * MM_TO_PT;
    let top = (A4_HEIGHT_MM - MARGIN_MM) * MM_TO_PT;

    content.set_stroke_rgb(0.1, 0.1, 0.1);
    content.set_line_width(GUIDE_WIDTH_PT);
    content.move_to(left, bottom);
    content.line_to(right, bottom);
    content.line_to(right, top);
    content.line_to(left, top);
    content.close_and_stroke();
}

#[cfg(test)]
mod tests {
    use lopdf::{Document, Object};

    use super::{A4_HEIGHT_MM, A4_WIDTH_MM, GUIDE_WIDTH_PT, MARGIN_MM, generate_mosaic};

    const MM_TO_PT: f32 = 72.0 / 25.4;

    #[test]
    fn produces_four_exact_a4_pages_with_vector_guides() {
        let output = generate_mosaic(2, 2, 20);
        let document = Document::load_mem(&output.bytes).unwrap();
        let pages = document.get_pages();
        assert_eq!(pages.len(), 4);

        for page_id in pages.values() {
            let page = document.get_object(*page_id).unwrap().as_dict().unwrap();
            let media_box = resolve_array(&document, page.get(b"MediaBox").unwrap());
            assert_close(number(&media_box[2]), A4_WIDTH_MM * MM_TO_PT);
            assert_close(number(&media_box[3]), A4_HEIGHT_MM * MM_TO_PT);

            let content = document.get_page_content(*page_id).unwrap();
            let operations = lopdf::content::Content::decode(&content)
                .unwrap()
                .operations;
            assert!(
                operations
                    .iter()
                    .any(|operation| operation.operator == "Do")
            );
            let guide_width = operations
                .iter()
                .find(|operation| operation.operator == "w")
                .map(|operation| number(&operation.operands[0]))
                .unwrap();
            assert_close(guide_width, GUIDE_WIDTH_PT);

            let moves: Vec<_> = operations
                .iter()
                .filter(|operation| operation.operator == "m" || operation.operator == "l")
                .collect();
            assert_eq!(moves.len(), 4);
            assert_close(number(&moves[0].operands[0]), MARGIN_MM * MM_TO_PT);
            assert_close(number(&moves[0].operands[1]), MARGIN_MM * MM_TO_PT);
        }
    }

    fn resolve_array<'a>(document: &'a Document, object: &'a Object) -> &'a Vec<Object> {
        match object {
            Object::Array(array) => array,
            Object::Reference(id) => document.get_object(*id).unwrap().as_array().unwrap(),
            _ => panic!("expected PDF array"),
        }
    }

    fn number(object: &Object) -> f32 {
        match object {
            Object::Integer(value) => *value as f32,
            Object::Real(value) => *value,
            _ => panic!("expected PDF number"),
        }
    }

    fn assert_close(actual: f32, expected: f32) {
        assert!((actual - expected).abs() < 0.02, "{actual} != {expected}");
    }
}
