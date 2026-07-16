export type Orientation = "portrait" | "landscape";
export type SizingMode = "page-grid" | "physical-size";
export type FitMode = "contain" | "cover";
export type HorizontalAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "center" | "bottom";
export type GuideStyle = "full-border" | "corner-marks";

export type ProjectSettings = {
  orientation: Orientation;
  poster: {
    sizingMode: SizingMode;
    widthPages: number;
    columns: number;
    rows: number;
    widthMm: number | null;
    heightMm: number | null;
    fit: FitMode;
    horizontalAlign: HorizontalAlign;
    verticalAlign: VerticalAlign;
  };
  print: {
    cuttingMarginMm: number;
    overlapMm: number;
    outputDpi: 150 | 200 | 300;
    compression: boolean;
    cuttingLines: {
      enabled: boolean;
      style: GuideStyle;
      widthPt: number;
      color: string;
    };
    pageLabels: boolean;
  };
};

export type ImageMetadata = {
  path: string;
  filename: string;
  widthPx: number;
  heightPx: number;
  format: string;
  fileSizeBytes: number;
  previewDataUrl: string;
};

export type RectMm = { x: number; y: number; width: number; height: number };

export type PageLayout = {
  index: number;
  row: number;
  column: number;
  label: string;
  posterRect: RectMm;
  imageRectOnPage: RectMm | null;
  sourceCropPx: RectMm | null;
};

export type LayoutSummary = {
  paperWidthMm: number;
  paperHeightMm: number;
  tileWidthMm: number;
  tileHeightMm: number;
  posterWidthMm: number;
  posterHeightMm: number;
  linkedWidthMm: number;
  linkedHeightMm: number;
  imageRect: RectMm;
  columns: number;
  rows: number;
  pageCount: number;
  effectiveSourceDpi: number;
  pageCountWarning: boolean;
  quality: "good" | "fair" | "low";
  pages: PageLayout[];
};

export type ExportResult = { destination: string; pageCount: number };

export type AppError = { code: string; message: string };
