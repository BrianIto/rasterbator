import { t } from "../../lib/i18n";
import type { ImageMetadata, LayoutSummary, ProjectSettings } from "../../types/contracts";

type ViewTransform = {
  zoom: number;
  pan: { x: number; y: number };
};

type PosterProps = ViewTransform & {
  image: ImageMetadata;
  layout: LayoutSummary;
  onSelectPage(index: number): void;
};

export function PosterSvg({ image, layout, zoom, pan, onSelectPage }: PosterProps) {
  return (
    <svg
      className="poster"
      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      viewBox={`0 0 ${layout.posterWidthMm} ${layout.posterHeightMm}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={image.filename}
    >
      <rect width={layout.posterWidthMm} height={layout.posterHeightMm} fill="white" />
      <image
        href={image.previewDataUrl}
        x={layout.imageRect.x}
        y={layout.imageRect.y}
        width={layout.imageRect.width}
        height={layout.imageRect.height}
        preserveAspectRatio="none"
      />
      {layout.pages.map((page) => (
        <g
          className="page-boundary selectable-page"
          key={page.index}
          role="button"
          tabIndex={0}
          aria-label={page.label}
          onClick={() => onSelectPage(page.index)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") onSelectPage(page.index);
          }}
        >
          <rect
            x={page.posterRect.x}
            y={page.posterRect.y}
            width={page.posterRect.width}
            height={page.posterRect.height}
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={page.posterRect.x + 7} cy={page.posterRect.y + 7} r="5" />
          <text x={page.posterRect.x + 7} y={page.posterRect.y + 8.7}>
            {t("preview.pageLabel", { number: page.index + 1 })}
          </text>
        </g>
      ))}
    </svg>
  );
}

type SheetProps = ViewTransform & {
  image: ImageMetadata;
  layout: LayoutSummary;
  settings: ProjectSettings;
  pageIndex: number;
};

export function SheetSvg({ image, layout, settings, pageIndex, zoom, pan }: SheetProps) {
  const page = layout.pages[pageIndex];
  if (!page) return null;
  const margin = settings.print.cuttingMarginMm;
  const crop = page.sourceCropPx;
  const destination = page.imageRectOnPage;
  const corner = 5;
  const guideColor = settings.print.cuttingLines.color;

  return (
    <svg
      className="poster sheet-svg"
      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      viewBox={`0 0 ${layout.paperWidthMm} ${layout.paperHeightMm}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={page.label}
    >
      <rect width={layout.paperWidthMm} height={layout.paperHeightMm} fill="white" />
      {crop && destination && (
        <svg
          x={destination.x}
          y={destination.y}
          width={destination.width}
          height={destination.height}
          viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`}
          preserveAspectRatio="none"
          overflow="hidden"
        >
          <image
            href={image.previewDataUrl}
            width={image.widthPx}
            height={image.heightPx}
            preserveAspectRatio="none"
          />
        </svg>
      )}
      {settings.print.cuttingLines.enabled &&
        (settings.print.cuttingLines.style === "full-border" ? (
          <rect
            className="cutting-guide"
            x={margin}
            y={margin}
            width={layout.paperWidthMm - margin * 2}
            height={layout.paperHeightMm - margin * 2}
            fill="none"
            stroke={guideColor}
            vectorEffect="non-scaling-stroke"
          />
        ) : (
          <path
            className="cutting-guide"
            d={`M ${margin - corner} ${margin} H ${margin} V ${margin - corner}
                M ${layout.paperWidthMm - margin + corner} ${margin} H ${layout.paperWidthMm - margin} V ${margin - corner}
                M ${layout.paperWidthMm - margin + corner} ${layout.paperHeightMm - margin} H ${layout.paperWidthMm - margin} V ${layout.paperHeightMm - margin + corner}
                M ${margin - corner} ${layout.paperHeightMm - margin} H ${margin} V ${layout.paperHeightMm - margin + corner}`}
            fill="none"
            stroke={guideColor}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      {settings.print.pageLabels && (
        <text className="sheet-label" x={layout.paperWidthMm / 2} y={margin / 2 + 2}>
          {page.label}
        </text>
      )}
    </svg>
  );
}
