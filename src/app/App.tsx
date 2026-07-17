import { RiFilePdf2Line, RiImageAddLine, RiRestartLine } from "@remixicon/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyState } from "../features/import/EmptyState";
import { PreviewWorkspace } from "../features/preview/PreviewWorkspace";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { type DesktopAdapter, errorMessage, tauriDesktop } from "../lib/desktop";
import { t } from "../lib/i18n";
import { defaultSettings, loadSettings, saveSettings } from "../lib/settings";
import type { ImageMetadata, LayoutSummary, ProjectSettings } from "../types/contracts";
import { StatusBar } from "./StatusBar";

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
          <SettingsPanel
            image={image}
            layout={layout}
            settings={settings}
            onReplace={() => void chooseImage()}
            onSettingsChange={setSettings}
          />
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
