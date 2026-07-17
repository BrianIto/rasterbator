import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiFullscreenLine,
  RiZoomInLine,
  RiZoomOutLine,
} from "@remixicon/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "../../lib/i18n";
import type { ImageMetadata, LayoutSummary, ProjectSettings } from "../../types/contracts";
import { PosterSvg, SheetSvg } from "./PreviewCanvases";

type Props = {
  image: ImageMetadata;
  layout: LayoutSummary | null;
  settings: ProjectSettings;
  error: string | null;
};

export function PreviewWorkspace({ image, layout, settings, error }: Props) {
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
