import { t } from "../lib/i18n";
import type { LayoutSummary } from "../types/contracts";

type Props = {
  layout: LayoutSummary | null;
  hasImage: boolean;
  error: string | null;
};

export function StatusBar({ layout, hasImage, error }: Props) {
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
