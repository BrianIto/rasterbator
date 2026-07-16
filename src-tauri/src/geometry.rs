use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::project::{
    FitMode, HorizontalAlign, Orientation, ProjectSettings, SizingMode, VerticalAlign,
};

const A4_WIDTH_MM: f64 = 210.0;
const A4_HEIGHT_MM: f64 = 297.0;
const WARNING_PAGE_COUNT: u32 = 100;
const MAX_PAGE_COUNT: u32 = 400;

pub fn millimeters_to_points(millimeters: f64) -> f64 {
    millimeters * 72.0 / 25.4
}

pub fn millimeters_to_pixels(millimeters: f64, dpi: u16) -> u32 {
    (millimeters * f64::from(dpi) / 25.4).round() as u32
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutRequest {
    pub source_width_px: u32,
    pub source_height_px: u32,
    pub settings: ProjectSettings,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RectMm {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageLayout {
    pub index: u32,
    pub row: u16,
    pub column: u16,
    pub label: String,
    pub poster_rect: RectMm,
    pub image_rect_on_page: Option<RectMm>,
    pub source_crop_px: Option<RectMm>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutSummary {
    pub paper_width_mm: f64,
    pub paper_height_mm: f64,
    pub tile_width_mm: f64,
    pub tile_height_mm: f64,
    pub poster_width_mm: f64,
    pub poster_height_mm: f64,
    pub linked_width_mm: f64,
    pub linked_height_mm: f64,
    pub image_rect: RectMm,
    pub columns: u16,
    pub rows: u16,
    pub page_count: u32,
    pub effective_source_dpi: f64,
    pub page_count_warning: bool,
    pub quality: &'static str,
    pub pages: Vec<PageLayout>,
}

pub fn calculate_layout(request: &LayoutRequest) -> Result<LayoutSummary, AppError> {
    let settings = &request.settings;
    if request.source_width_px == 0 || request.source_height_px == 0 {
        return Err(invalid(
            "source",
            "The source image has invalid dimensions.",
        ));
    }

    let (paper_width, paper_height) = match settings.orientation {
        Orientation::Portrait => (A4_WIDTH_MM, A4_HEIGHT_MM),
        Orientation::Landscape => (A4_HEIGHT_MM, A4_WIDTH_MM),
    };
    validate_finite(settings)?;
    let margin = settings.print.cutting_margin_mm;
    if !(2.0..paper_width.min(paper_height) / 2.0).contains(&margin) {
        return Err(invalid(
            "cutting-margin",
            "Cutting margin must be at least 2 mm and leave a retained image tile.",
        ));
    }
    if settings.print.page_labels && margin < 8.0 {
        return Err(invalid(
            "page-labels",
            "Page labels require a cutting margin of at least 8 mm.",
        ));
    }
    if !matches!(settings.print.output_dpi, 150 | 200 | 300) {
        return Err(invalid(
            "output-dpi",
            "Output DPI must be 150, 200, or 300.",
        ));
    }
    if settings.print.cutting_lines.width_pt <= 0.0 || settings.print.cutting_lines.width_pt > 3.0 {
        return Err(invalid(
            "guide-width",
            "Cutting guide width must be greater than 0 and no more than 3 pt.",
        ));
    }
    if !valid_hex_color(&settings.print.cutting_lines.color) {
        return Err(invalid(
            "guide-color",
            "Guide color must use #RRGGBB format.",
        ));
    }

    let tile_width = paper_width - margin * 2.0;
    let tile_height = paper_height - margin * 2.0;
    let overlap = settings.print.overlap_mm;
    if overlap < 0.0 || overlap >= tile_width.min(tile_height) {
        return Err(invalid(
            "overlap",
            "Overlap must be zero or smaller than both retained tile dimensions.",
        ));
    }
    let step_x = tile_width - overlap;
    let step_y = tile_height - overlap;
    let (columns, rows) = grid_dimensions(request, tile_width, tile_height, step_x, step_y)?;
    let page_count = u32::from(columns) * u32::from(rows);
    if page_count > MAX_PAGE_COUNT {
        return Err(AppError::new(
            "page-limit",
            format!("This layout needs {page_count} pages; the maximum is {MAX_PAGE_COUNT}."),
        ));
    }

    let poster_width = tile_width + f64::from(columns.saturating_sub(1)) * step_x;
    let poster_height = tile_height + f64::from(rows.saturating_sub(1)) * step_y;
    let (linked_width, linked_height) = match settings.poster.sizing_mode {
        SizingMode::PageGrid => page_width_dimensions(request, tile_width, step_x)?,
        SizingMode::PhysicalSize => physical_dimensions(request)?,
    };
    let source_width = f64::from(request.source_width_px);
    let source_height = f64::from(request.source_height_px);
    let scale_x = poster_width / source_width;
    let scale_y = poster_height / source_height;
    let image_scale = match settings.poster.fit {
        FitMode::Contain => linked_width / source_width,
        FitMode::Cover => scale_x.max(scale_y),
    };
    let image_width = source_width * image_scale;
    let image_height = source_height * image_scale;
    let image_x = align_offset(poster_width - image_width, settings.poster.horizontal_align);
    let image_y = vertical_offset(poster_height - image_height, settings.poster.vertical_align);
    let image_rect = RectMm {
        x: image_x,
        y: image_y,
        width: image_width,
        height: image_height,
    };

    let mut pages = Vec::with_capacity(page_count as usize);
    for row in 0..rows {
        for column in 0..columns {
            let poster_rect = RectMm {
                x: f64::from(column) * step_x,
                y: f64::from(row) * step_y,
                width: tile_width,
                height: tile_height,
            };
            let intersection = intersect(poster_rect, image_rect);
            let (image_rect_on_page, source_crop_px) = match intersection {
                Some(rect) => (
                    Some(RectMm {
                        x: margin + rect.x - poster_rect.x,
                        y: margin + rect.y - poster_rect.y,
                        width: rect.width,
                        height: rect.height,
                    }),
                    Some(RectMm {
                        x: (rect.x - image_rect.x) / image_scale,
                        y: (rect.y - image_rect.y) / image_scale,
                        width: rect.width / image_scale,
                        height: rect.height / image_scale,
                    }),
                ),
                None => (None, None),
            };
            let index = u32::from(row) * u32::from(columns) + u32::from(column);
            pages.push(PageLayout {
                index,
                row,
                column,
                label: format!("Row {} / Column {}", row + 1, column + 1),
                poster_rect,
                image_rect_on_page,
                source_crop_px,
            });
        }
    }

    let effective_source_dpi = 25.4 / image_scale;
    let quality = if effective_source_dpi >= 150.0 {
        "good"
    } else if effective_source_dpi >= 100.0 {
        "fair"
    } else {
        "low"
    };

    Ok(LayoutSummary {
        paper_width_mm: paper_width,
        paper_height_mm: paper_height,
        tile_width_mm: tile_width,
        tile_height_mm: tile_height,
        poster_width_mm: poster_width,
        poster_height_mm: poster_height,
        linked_width_mm: linked_width,
        linked_height_mm: linked_height,
        image_rect,
        columns,
        rows,
        page_count,
        effective_source_dpi,
        page_count_warning: page_count > WARNING_PAGE_COUNT,
        quality,
        pages,
    })
}

fn grid_dimensions(
    request: &LayoutRequest,
    tile_width: f64,
    tile_height: f64,
    step_x: f64,
    step_y: f64,
) -> Result<(u16, u16), AppError> {
    let poster = &request.settings.poster;
    match poster.sizing_mode {
        SizingMode::PageGrid => {
            let (width, height) = page_width_dimensions(request, tile_width, step_x)?;
            let columns = required_tiles(width, tile_width, step_x)?;
            let rows = required_tiles(height, tile_height, step_y)?;
            Ok((columns, rows))
        }
        SizingMode::PhysicalSize => {
            let (width, height) = physical_dimensions(request)?;
            let columns = required_tiles(width, tile_width, step_x)?;
            let rows = required_tiles(height, tile_height, step_y)?;
            Ok((columns, rows))
        }
    }
}

fn page_width_dimensions(
    request: &LayoutRequest,
    tile_width: f64,
    step_x: f64,
) -> Result<(f64, f64), AppError> {
    let page_widths = request.settings.poster.width_pages;
    if page_widths <= 0.0 || page_widths > 400.0 {
        return Err(invalid(
            "page-width",
            "Poster width must be greater than 0 and no more than 400 pages.",
        ));
    }
    let width = if page_widths <= 1.0 {
        tile_width * page_widths
    } else {
        tile_width + (page_widths - 1.0) * step_x
    };
    let source_aspect = f64::from(request.source_width_px) / f64::from(request.source_height_px);
    Ok((width, width / source_aspect))
}

fn physical_dimensions(request: &LayoutRequest) -> Result<(f64, f64), AppError> {
    let poster = &request.settings.poster;
    let aspect = f64::from(request.source_width_px) / f64::from(request.source_height_px);
    match (poster.width_mm, poster.height_mm) {
        (Some(width), _) if width > 0.0 => Ok((width, width / aspect)),
        (_, Some(height)) if height > 0.0 => Ok((height * aspect, height)),
        _ => Err(invalid(
            "physical-size",
            "Enter a poster width or height greater than zero.",
        )),
    }
}

fn required_tiles(target: f64, tile: f64, step: f64) -> Result<u16, AppError> {
    let count = if target <= tile {
        1.0
    } else {
        1.0 + ((target - tile) / step).ceil()
    };
    if count > f64::from(u16::MAX) {
        Err(invalid(
            "physical-size",
            "Requested physical size is too large.",
        ))
    } else {
        Ok(count as u16)
    }
}

fn validate_finite(settings: &ProjectSettings) -> Result<(), AppError> {
    let values = [
        settings.print.cutting_margin_mm,
        settings.print.overlap_mm,
        settings.print.cutting_lines.width_pt,
        settings.poster.width_pages,
        settings.poster.width_mm.unwrap_or(1.0),
        settings.poster.height_mm.unwrap_or(1.0),
    ];
    if values.into_iter().all(f64::is_finite) {
        Ok(())
    } else {
        Err(invalid(
            "numeric-value",
            "All numeric settings must be finite.",
        ))
    }
}

fn valid_hex_color(value: &str) -> bool {
    value.len() == 7
        && value.starts_with('#')
        && value[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn align_offset(space: f64, align: HorizontalAlign) -> f64 {
    match align {
        HorizontalAlign::Left => 0.0,
        HorizontalAlign::Center => space / 2.0,
        HorizontalAlign::Right => space,
    }
}

fn vertical_offset(space: f64, align: VerticalAlign) -> f64 {
    match align {
        VerticalAlign::Top => 0.0,
        VerticalAlign::Center => space / 2.0,
        VerticalAlign::Bottom => space,
    }
}

fn intersect(a: RectMm, b: RectMm) -> Option<RectMm> {
    let left = a.x.max(b.x);
    let top = a.y.max(b.y);
    let right = (a.x + a.width).min(b.x + b.width);
    let bottom = (a.y + a.height).min(b.y + b.height);
    (right > left && bottom > top).then_some(RectMm {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
    })
}

fn invalid(code: &'static str, message: &'static str) -> AppError {
    AppError::new(code, message)
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;
    use crate::project::{FitMode, HorizontalAlign, Orientation, ProjectSettings, VerticalAlign};

    fn request() -> LayoutRequest {
        LayoutRequest {
            source_width_px: 2400,
            source_height_px: 1600,
            settings: ProjectSettings::default(),
        }
    }

    #[test]
    fn converts_physical_units_with_explicit_nearest_pixel_rounding() {
        assert!((millimeters_to_points(25.4) - 72.0).abs() < 1e-9);
        assert_eq!(millimeters_to_pixels(25.4, 300), 300);
        assert_eq!(millimeters_to_pixels(10.0, 150), 59);
    }

    #[test]
    fn two_pages_wide_derives_one_row_for_a_landscape_source() {
        let layout = calculate_layout(&request()).unwrap();
        assert_eq!(
            (layout.tile_width_mm, layout.tile_height_mm),
            (190.0, 277.0)
        );
        assert_eq!(
            (layout.poster_width_mm, layout.poster_height_mm),
            (380.0, 277.0)
        );
        assert_eq!((layout.columns, layout.rows), (2, 1));
        assert_eq!(layout.page_count, 2);
        assert_eq!(layout.pages[1].label, "Row 1 / Column 2");
        assert_eq!(layout.pages[1].index, 1);
    }

    #[test]
    fn landscape_swaps_physical_page_dimensions() {
        let mut input = request();
        input.settings.orientation = Orientation::Landscape;
        let layout = calculate_layout(&input).unwrap();
        assert_eq!(
            (layout.paper_width_mm, layout.paper_height_mm),
            (297.0, 210.0)
        );
        assert_eq!(
            (layout.tile_width_mm, layout.tile_height_mm),
            (277.0, 190.0)
        );
    }

    #[test]
    fn overlap_changes_steps_and_preserves_repeated_poster_coordinates() {
        let mut input = request();
        input.settings.print.overlap_mm = 5.0;
        let layout = calculate_layout(&input).unwrap();
        assert_eq!(layout.poster_width_mm, 375.0);
        assert_eq!(layout.pages[1].poster_rect.x, 185.0);
        assert_eq!(
            layout.pages[0].poster_rect.x + layout.pages[0].poster_rect.width,
            190.0
        );
    }

    #[test]
    fn decimal_page_width_preserves_aspect_and_contain_cover_respect_alignment() {
        let mut input = request();
        input.settings.poster.width_pages = 1.3;
        input.settings.poster.fit = FitMode::Contain;
        input.settings.poster.horizontal_align = HorizontalAlign::Right;
        let contain = calculate_layout(&input).unwrap();
        assert_eq!((contain.columns, contain.rows), (2, 1));
        assert!((contain.linked_width_mm - 247.0).abs() < 1e-9);
        assert!((contain.linked_height_mm - 164.666_666_666_666_66).abs() < 1e-9);
        assert!((contain.image_rect.x + contain.image_rect.width - 380.0).abs() < 1e-9);

        input.settings.poster.fit = FitMode::Cover;
        input.settings.poster.vertical_align = VerticalAlign::Bottom;
        let cover = calculate_layout(&input).unwrap();
        assert!((cover.image_rect.y + cover.image_rect.height - 277.0).abs() < 1e-9);
        assert!(cover.pages[0].source_crop_px.unwrap().width < 2400.0);
    }

    #[test]
    fn physical_size_derives_linked_dimension_and_grid_from_source_aspect() {
        let mut input = request();
        input.settings.poster.sizing_mode = SizingMode::PhysicalSize;
        input.settings.poster.width_mm = Some(600.0);
        let layout = calculate_layout(&input).unwrap();
        assert_eq!((layout.columns, layout.rows), (4, 2));
        assert_eq!(
            (layout.linked_width_mm, layout.linked_height_mm),
            (600.0, 400.0)
        );

        input.settings.poster.width_mm = None;
        input.settings.poster.height_mm = Some(500.0);
        let height_driven = calculate_layout(&input).unwrap();
        assert_eq!(
            (
                height_driven.linked_width_mm,
                height_driven.linked_height_mm
            ),
            (750.0, 500.0)
        );
    }

    #[test]
    fn warns_above_one_hundred_and_rejects_above_four_hundred_pages() {
        let mut input = request();
        input.settings.poster.width_pages = 16.0;
        assert!(calculate_layout(&input).unwrap().page_count_warning);
        input.settings.poster.width_pages = 30.0;
        assert_eq!(calculate_layout(&input).unwrap_err().code, "page-limit");
    }

    #[test]
    fn validates_margin_overlap_labels_and_guides() {
        let mut input = request();
        input.settings.print.cutting_margin_mm = 1.0;
        assert_eq!(calculate_layout(&input).unwrap_err().code, "cutting-margin");
        input.settings.print.cutting_margin_mm = 7.0;
        input.settings.print.page_labels = true;
        assert_eq!(calculate_layout(&input).unwrap_err().code, "page-labels");
        input.settings.print.page_labels = false;
        input.settings.print.overlap_mm = 500.0;
        assert_eq!(calculate_layout(&input).unwrap_err().code, "overlap");
    }

    proptest! {
        #[test]
        fn every_valid_page_width_preserves_aspect_and_produces_finite_tiles(
            width_pages in 0.1f64..=20.0,
            use_cover in any::<bool>(),
        ) {
            let mut input = request();
            input.settings.poster.width_pages = width_pages;
            input.settings.poster.fit = if use_cover { FitMode::Cover } else { FitMode::Contain };
            let layout = calculate_layout(&input).unwrap();
            prop_assert_eq!(layout.page_count, u32::from(layout.columns) * u32::from(layout.rows));
            let source_aspect = f64::from(input.source_width_px) / f64::from(input.source_height_px);
            let rendered_aspect = layout.image_rect.width / layout.image_rect.height;
            prop_assert!((source_aspect - rendered_aspect).abs() < 1e-9);
            let pages_are_valid = layout.pages.iter().all(|page| {
                page.poster_rect.width > 0.0
                    && page.poster_rect.height > 0.0
                    && page.poster_rect.x.is_finite()
                    && page.poster_rect.y.is_finite()
            });
            prop_assert!(pages_are_valid);
        }
    }
}
