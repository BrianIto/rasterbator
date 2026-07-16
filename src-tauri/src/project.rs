use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Orientation {
    Portrait,
    Landscape,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum SizingMode {
    PageGrid,
    PhysicalSize,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum FitMode {
    Contain,
    Cover,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum HorizontalAlign {
    Left,
    Center,
    Right,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum VerticalAlign {
    Top,
    Center,
    Bottom,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum GuideStyle {
    FullBorder,
    CornerMarks,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PosterSettings {
    pub sizing_mode: SizingMode,
    #[serde(default = "default_width_pages")]
    pub width_pages: f64,
    pub columns: u16,
    pub rows: u16,
    pub width_mm: Option<f64>,
    pub height_mm: Option<f64>,
    pub fit: FitMode,
    pub horizontal_align: HorizontalAlign,
    pub vertical_align: VerticalAlign,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CuttingLineSettings {
    pub enabled: bool,
    pub style: GuideStyle,
    pub width_pt: f64,
    pub color: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintSettings {
    pub cutting_margin_mm: f64,
    pub overlap_mm: f64,
    pub output_dpi: u16,
    #[serde(default)]
    pub compression: bool,
    pub cutting_lines: CuttingLineSettings,
    pub page_labels: bool,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSettings {
    pub orientation: Orientation,
    pub poster: PosterSettings,
    pub print: PrintSettings,
}

const fn default_width_pages() -> f64 {
    2.0
}

impl Default for ProjectSettings {
    fn default() -> Self {
        Self {
            orientation: Orientation::Portrait,
            poster: PosterSettings {
                sizing_mode: SizingMode::PageGrid,
                width_pages: default_width_pages(),
                columns: 2,
                rows: 2,
                width_mm: Some(380.0),
                height_mm: None,
                fit: FitMode::Contain,
                horizontal_align: HorizontalAlign::Center,
                vertical_align: VerticalAlign::Center,
            },
            print: PrintSettings {
                cutting_margin_mm: 10.0,
                overlap_mm: 0.0,
                output_dpi: 150,
                compression: false,
                cutting_lines: CuttingLineSettings {
                    enabled: true,
                    style: GuideStyle::FullBorder,
                    width_pt: 0.25,
                    color: "#262626".to_string(),
                },
                page_labels: false,
            },
        }
    }
}
