import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiFilePdf2Line,
  RiFullscreenLine,
  RiImageAddLine,
  RiLink,
  RiRestartLine,
  RiShieldCheckLine,
  RiZoomInLine,
  RiZoomOutLine,
} from "@remixicon/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { type DesktopAdapter, errorMessage, tauriDesktop } from "../lib/desktop";
import { t } from "../lib/i18n";
import { defaultSettings, loadSettings, saveSettings } from "../lib/settings";
import type { ImageMetadata, LayoutSummary, ProjectSettings } from "../types/contracts";
import { NumberField } from "./NumberField";
import { Segmented } from "./Segmented";

type Props = { desktop?: DesktopAdapter };

type LoadState = "idle" | "loading";
type ExportState = "idle" | "exporting";

export function App({ desktop = tauriDesktop }: Props) {
  const [settings, setSettings] = useState<ProjectSettings>(loadSettings);
  const [image, setImage] = useState<ImageMetadata | null>(null);
  const [layout, setLayout] = useState<LayoutSummary | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [exportState, setExportState] = useState<ExportState>("idle");
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const layoutRequest = useRef(0);

  useEffect(() => saveSettings(settings), [settings]);

  useEffect(() => {
    if (!image) return;
    const requestId = ++layoutRequest.current;
    void desktop
      .calculateLayout(image, settings)
      .then((nextLayout) => {
        if (requestId === layoutRequest.current) {
          setLayout(nextLayout);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (requestId === layoutRequest.current) setError(errorMessage(reason));
      });
  }, [desktop, image, settings]);

  const importPath = useCallback(
    async (path: string) => {
      if (image && !window.confirm(t("import.replaceConfirm"))) return;
      setLoadState("loading");
      setError(null);
      try {
        const nextImage = await desktop.openImage(path);
        setImage(nextImage);
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        setLoadState("idle");
        setIsDragging(false);
      }
    },
    [desktop, image],
  );

  const chooseImage = useCallback(async () => {
    try {
      const path = await desktop.chooseImage();
      if (path) await importPath(path);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [desktop, importPath]);

  const exportPdf = useCallback(async () => {
    if (!image || !layout || error || exportState === "exporting") return;
    setExportNotice(null);
    try {
      const basename = image.filename.replace(/\.[^.]+$/, "");
      const selected = await desktop.choosePdfDestination(`${basename}.pdf`);
      if (!selected) return;
      const destination = selected.toLowerCase().endsWith(".pdf") ? selected : `${selected}.pdf`;
      setExportState("exporting");
      const result = await desktop.exportPdf(image, settings, destination);
      setExportNotice(t("export.success", { pages: result.pageCount }));
    } catch (reason) {
      setExportNotice(`${t("export.failure")}: ${errorMessage(reason)}`);
    } finally {
      setExportState("idle");
    }
  }, [desktop, error, exportState, image, layout, settings]);

  useEffect(() => {
    let dispose: () => void = () => undefined;
    void desktop
      .onFileDrop((paths) => {
        const firstPath = paths[0];
        if (firstPath) void importPath(firstPath);
      })
      .then((unlisten) => {
        dispose = unlisten;
      });
    return () => dispose();
  }, [desktop, importPath]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey && event.key.toLowerCase() === "o") {
        event.preventDefault();
        void chooseImage();
      }
      if (event.metaKey && event.key.toLowerCase() === "e") {
        event.preventDefault();
        void exportPdf();
      }
      if (event.key === "Escape") setIsDragging(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chooseImage, exportPdf]);

  const updatePoster = (changes: Partial<ProjectSettings["poster"]>) => {
    setSettings((current) => ({
      ...current,
      poster: { ...current.poster, ...changes },
    }));
  };

  const updatePrint = (changes: Partial<ProjectSettings["print"]>) => {
    setSettings((current) => ({
      ...current,
      print: { ...current.print, ...changes },
    }));
  };

  const updateGuides = (changes: Partial<ProjectSettings["print"]["cuttingLines"]>) => {
    setSettings((current) => ({
      ...current,
      print: {
        ...current.print,
        cuttingLines: { ...current.print.cuttingLines, ...changes },
      },
    }));
  };

  return (
    <main
      className={`app-shell ${isDragging ? "is-dragging" : ""}`}
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setIsDragging(false);
      }}
    >
      <header className="toolbar">
        <div className="brand">
          <strong>{t("app.name")}</strong>
          {image && <small title={image.path}>{image.filename}</small>}
        </div>
        <div className="toolbar-actions">
          <button className="quiet-button" type="button" onClick={() => void chooseImage()}>
            <RiImageAddLine aria-hidden="true" />
            {t("app.open")}
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label={t("app.reset")}
            title={t("app.reset")}
            onClick={() => setSettings(structuredClone(defaultSettings))}
          >
            <RiRestartLine aria-hidden="true" />
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={!image || !layout || Boolean(error) || exportState === "exporting"}
            onClick={() => void exportPdf()}
          >
            <RiFilePdf2Line aria-hidden="true" />
            {exportState === "exporting" ? t("app.exporting") : t("app.export")}
          </button>
        </div>
      </header>

      {!image ? (
        <EmptyState
          loading={loadState === "loading"}
          error={error}
          onChoose={() => void chooseImage()}
        />
      ) : (
        <div className="configured-layout">
          <aside className="settings-panel" aria-label={t("settings.poster")}>
            <SourceCard image={image} onReplace={() => void chooseImage()} />

            <SettingsSection title={t("settings.poster")}>
              <Segmented
                label={t("settings.poster")}
                value={settings.poster.sizingMode}
                options={[
                  { value: "page-grid", label: t("settings.sheets") },
                  { value: "physical-size", label: t("settings.physical") },
                ]}
                onChange={(sizingMode) => updatePoster({ sizingMode })}
              />
              {settings.poster.sizingMode === "page-grid" ? (
                <div className="width-pages-field">
                  <NumberField
                    label={t("settings.widthPages")}
                    value={settings.poster.widthPages}
                    min={0.1}
                    max={400}
                    step={0.1}
                    onChange={(widthPages) => updatePoster({ widthPages })}
                  />
                  <small>{t("settings.widthPagesHelp")}</small>
                </div>
              ) : (
                <>
                  <div className="field-row linked-fields">
                    <NumberField
                      label={t("settings.widthCm")}
                      value={
                        settings.poster.widthMm !== null
                          ? settings.poster.widthMm / 10
                          : (layout?.linkedWidthMm ?? 600) / 10
                      }
                      min={1}
                      max={10_000}
                      step={1}
                      onChange={(widthCm) =>
                        updatePoster({ widthMm: widthCm * 10, heightMm: null })
                      }
                    />
                    <NumberField
                      label={t("settings.heightCm")}
                      value={
                        settings.poster.heightMm !== null
                          ? settings.poster.heightMm / 10
                          : (layout?.linkedHeightMm ?? 400) / 10
                      }
                      min={1}
                      max={10_000}
                      step={1}
                      onChange={(heightCm) =>
                        updatePoster({ widthMm: null, heightMm: heightCm * 10 })
                      }
                    />
                  </div>
                  <p className="aspect-lock">
                    <RiLink aria-hidden="true" />
                    {t("settings.aspectLocked")}
                  </p>
                </>
              )}
            </SettingsSection>

            <SettingsSection title={t("settings.paper")}>
              <p className="fixed-value">{t("settings.a4")}</p>
              <Segmented
                label={t("settings.paper")}
                value={settings.orientation}
                options={[
                  { value: "portrait", label: t("settings.portrait") },
                  { value: "landscape", label: t("settings.landscape") },
                ]}
                onChange={(orientation) => setSettings((current) => ({ ...current, orientation }))}
              />
            </SettingsSection>

            <SettingsSection title={t("settings.fit")}>
              <Segmented
                label={t("settings.fit")}
                value={settings.poster.fit}
                options={[
                  { value: "contain", label: t("settings.contain") },
                  { value: "cover", label: t("settings.cover") },
                ]}
                onChange={(fit) => updatePoster({ fit })}
              />
              <Segmented
                label={t("settings.horizontal")}
                value={settings.poster.horizontalAlign}
                options={[
                  { value: "left", label: t("settings.left") },
                  { value: "center", label: t("settings.center") },
                  { value: "right", label: t("settings.right") },
                ]}
                onChange={(horizontalAlign) => updatePoster({ horizontalAlign })}
              />
              <Segmented
                label={t("settings.vertical")}
                value={settings.poster.verticalAlign}
                options={[
                  { value: "top", label: t("settings.top") },
                  { value: "center", label: t("settings.center") },
                  { value: "bottom", label: t("settings.bottom") },
                ]}
                onChange={(verticalAlign) => updatePoster({ verticalAlign })}
              />
            </SettingsSection>

            <SettingsSection title={t("settings.cutting")}>
              <NumberField
                label={t("settings.margin")}
                value={settings.print.cuttingMarginMm}
                min={2}
                max={100}
                step={1}
                onChange={(cuttingMarginMm) => updatePrint({ cuttingMarginMm })}
              />
              <Toggle
                label={t("settings.guides")}
                checked={settings.print.cuttingLines.enabled}
                onChange={(enabled) => updateGuides({ enabled })}
              />
              <p className="help-copy">{t("settings.cuttingHelp")}</p>
              <details>
                <summary>{t("settings.more")}</summary>
                <Segmented
                  label={t("settings.guideStyle")}
                  value={settings.print.cuttingLines.style}
                  options={[
                    { value: "full-border", label: t("settings.fullBorder") },
                    { value: "corner-marks", label: t("settings.cornerMarks") },
                  ]}
                  onChange={(style) => updateGuides({ style })}
                />
                <div className="field-row">
                  <NumberField
                    label={t("settings.lineWidth")}
                    value={settings.print.cuttingLines.widthPt}
                    min={0.1}
                    max={3}
                    step={0.05}
                    onChange={(widthPt) => updateGuides({ widthPt })}
                  />
                  <label className="color-field">
                    <span>{t("settings.lineColor")}</span>
                    <input
                      type="color"
                      value={settings.print.cuttingLines.color}
                      onChange={(event) => updateGuides({ color: event.currentTarget.value })}
                    />
                  </label>
                </div>
                <NumberField
                  label={t("settings.overlap")}
                  value={settings.print.overlapMm}
                  min={0}
                  max={100}
                  step={1}
                  onChange={(overlapMm) => updatePrint({ overlapMm })}
                />
                <Toggle
                  label={t("settings.labels")}
                  checked={settings.print.pageLabels}
                  onChange={(pageLabels) => updatePrint({ pageLabels })}
                />
              </details>
            </SettingsSection>

            <SettingsSection title={t("settings.output")}>
              <Segmented
                label={t("settings.dpi")}
                value={String(settings.print.outputDpi)}
                options={[
                  { value: "150", label: "150" },
                  { value: "200", label: "200" },
                  { value: "300", label: "300" },
                ]}
                onChange={(dpi) => updatePrint({ outputDpi: Number(dpi) as 150 | 200 | 300 })}
              />
              <Toggle
                label={t("settings.compression")}
                checked={settings.print.compression}
                onChange={(compression) => updatePrint({ compression })}
              />
              {settings.print.compression && (
                <p className="compression-note">{t("settings.compressionHelp")}</p>
              )}
              <p className="print-reminder">{t("settings.printReminder")}</p>
            </SettingsSection>
          </aside>

          <PreviewWorkspace image={image} layout={layout} settings={settings} error={error} />
        </div>
      )}

      {exportNotice && (
        <div className="export-notice" role="status">
          {exportNotice}
        </div>
      )}
      <StatusBar layout={layout} hasImage={image !== null} error={error} />
    </main>
  );
}

function EmptyState({
  loading,
  error,
  onChoose,
}: {
  loading: boolean;
  error: string | null;
  onChoose(): void;
}) {
  return (
    <section className="workspace" aria-labelledby="import-title">
      <div className="import-target">
        <RiImageAddLine aria-hidden="true" size={48} />
        <h1 id="import-title">{t("import.title")}</h1>
        <button className="primary-button" type="button" onClick={onChoose} disabled={loading}>
          {loading ? t("import.loading") : t("import.choose")}
        </button>
        <p>{t("import.dropHint")}</p>
        <small className="privacy-note">
          <RiShieldCheckLine aria-hidden="true" /> {t("import.privacy")}
        </small>
        {error && (
          <div className="error-message" role="alert">
            <strong>{t("import.errorTitle")}</strong>
            <span>{error}</span>
          </div>
        )}
      </div>
    </section>
  );
}

function SourceCard({ image, onReplace }: { image: ImageMetadata; onReplace(): void }) {
  return (
    <section className="source-card">
      <img src={image.previewDataUrl} alt="" />
      <div>
        <strong>{image.filename}</strong>
        <span>{t("source.dimensions", { width: image.widthPx, height: image.heightPx })}</span>
        <span>
          {image.format} · {(image.fileSizeBytes / 1_000_000).toFixed(1)} MB
        </span>
      </div>
      <button type="button" onClick={onReplace}>
        {t("source.replace")}
      </button>
    </section>
  );
}

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}) {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    </label>
  );
}

function PreviewWorkspace({
  image,
  layout,
  settings,
  error,
}: {
  image: ImageMetadata;
  layout: LayoutSummary | null;
  settings: ProjectSettings;
  error: string | null;
}) {
  const [mode, setMode] = useState<"poster" | "sheet">("poster");
  const [selectedPage, setSelectedPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ pointerX: number; pointerY: number; panX: number; panY: number } | null>(
    null,
  );
  const pageIndex = layout ? Math.min(selectedPage, layout.pages.length - 1) : 0;

  const fitPreview = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.metaKey) return;
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setZoom((current) => Math.min(2, current + 0.25));
      } else if (event.key === "-") {
        event.preventDefault();
        setZoom((current) => Math.max(0.5, current - 0.25));
      } else if (event.key === "0") {
        event.preventDefault();
        fitPreview();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fitPreview]);

  const changeMode = (nextMode: "poster" | "sheet") => {
    setMode(nextMode);
    fitPreview();
  };

  return (
    <section className="preview-workspace" aria-labelledby="preview-title">
      <div className="preview-heading">
        <h1 id="preview-title">{t("preview.title")}</h1>
        <div className="preview-mode" aria-label={t("preview.title")}>
          <button
            type="button"
            aria-pressed={mode === "poster"}
            onClick={() => changeMode("poster")}
          >
            {t("preview.poster")}
          </button>
          <button type="button" aria-pressed={mode === "sheet"} onClick={() => changeMode("sheet")}>
            {t("preview.sheet")}
          </button>
        </div>
        <span>{t("preview.scaled")}</span>
      </div>
      {layout && (
        <div
          className={`poster-stage ${zoom > 1 ? "is-pannable" : ""}`}
          onPointerDown={(event) => {
            if (zoom <= 1) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              pointerX: event.clientX,
              pointerY: event.clientY,
              panX: pan.x,
              panY: pan.y,
            };
          }}
          onPointerMove={(event) => {
            if (!drag.current) return;
            setPan({
              x: drag.current.panX + event.clientX - drag.current.pointerX,
              y: drag.current.panY + event.clientY - drag.current.pointerY,
            });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          {mode === "poster" ? (
            <PosterSvg
              image={image}
              layout={layout}
              zoom={zoom}
              pan={pan}
              onSelectPage={(index) => {
                setSelectedPage(index);
                changeMode("sheet");
              }}
            />
          ) : (
            <SheetSvg
              image={image}
              layout={layout}
              settings={settings}
              pageIndex={pageIndex}
              zoom={zoom}
              pan={pan}
            />
          )}
        </div>
      )}
      {layout && (
        <div className="zoom-controls">
          {mode === "sheet" && (
            <>
              <button
                type="button"
                aria-label={t("preview.previousPage")}
                disabled={pageIndex === 0}
                onClick={() => setSelectedPage(Math.max(0, pageIndex - 1))}
              >
                <RiArrowLeftSLine aria-hidden="true" />
              </button>
              <span>{t("preview.pageOf", { page: pageIndex + 1, total: layout.pageCount })}</span>
              <button
                type="button"
                aria-label={t("preview.nextPage")}
                disabled={pageIndex >= layout.pages.length - 1}
                onClick={() => setSelectedPage(Math.min(layout.pages.length - 1, pageIndex + 1))}
              >
                <RiArrowRightSLine aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label={t("preview.zoomOut")}
            onClick={() => setZoom((current) => Math.max(0.5, current - 0.25))}
          >
            <RiZoomOutLine aria-hidden="true" />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label={t("preview.zoomIn")}
            onClick={() => setZoom((current) => Math.min(2, current + 0.25))}
          >
            <RiZoomInLine aria-hidden="true" />
          </button>
          <button type="button" aria-label={t("preview.fit")} onClick={fitPreview}>
            <RiFullscreenLine aria-hidden="true" />
          </button>
        </div>
      )}
      {error && (
        <div className="validation-card" role="alert">
          <strong>{t("validation.title")}</strong>
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}

function PosterSvg({
  image,
  layout,
  zoom,
  pan,
  onSelectPage,
}: {
  image: ImageMetadata;
  layout: LayoutSummary;
  zoom: number;
  pan: { x: number; y: number };
  onSelectPage(index: number): void;
}) {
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

function SheetSvg({
  image,
  layout,
  settings,
  pageIndex,
  zoom,
  pan,
}: {
  image: ImageMetadata;
  layout: LayoutSummary;
  settings: ProjectSettings;
  pageIndex: number;
  zoom: number;
  pan: { x: number; y: number };
}) {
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

function StatusBar({
  layout,
  hasImage,
  error,
}: {
  layout: LayoutSummary | null;
  hasImage: boolean;
  error: string | null;
}) {
  if (!hasImage) {
    return (
      <footer className="status" role="status">
        {t("status.ready")}
      </footer>
    );
  }
  if (!layout || error) {
    return (
      <footer className="status status-error" role="status">
        {error}
      </footer>
    );
  }
  return (
    <footer className="status" role="status">
      <span>{t("status.sheets", { columns: layout.columns, rows: layout.rows })}</span>
      <span>
        {t("status.size", {
          width: Math.round(layout.linkedWidthMm * 10) / 10,
          height: Math.round(layout.linkedHeightMm * 10) / 10,
        })}
      </span>
      <span>{t("status.pages", { count: layout.pageCount })}</span>
      <span>{t("status.dpi", { dpi: Math.round(layout.effectiveSourceDpi) })}</span>
      <strong className={`quality quality-${layout.quality}`}>
        {t(
          layout.quality === "good"
            ? "status.good"
            : layout.quality === "fair"
              ? "status.fair"
              : "status.low",
        )}
      </strong>
      {layout.pageCountWarning && <strong>{t("status.pageWarning")}</strong>}
    </footer>
  );
}
