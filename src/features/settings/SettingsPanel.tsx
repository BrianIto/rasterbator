import { RiLink } from "@remixicon/react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { NumberField } from "../../app/NumberField";
import { Segmented } from "../../app/Segmented";
import { t } from "../../lib/i18n";
import type { ImageMetadata, LayoutSummary, ProjectSettings } from "../../types/contracts";

type Props = {
  image: ImageMetadata;
  layout: LayoutSummary | null;
  settings: ProjectSettings;
  onReplace(): void;
  onSettingsChange: Dispatch<SetStateAction<ProjectSettings>>;
};

export function SettingsPanel({ image, layout, settings, onReplace, onSettingsChange }: Props) {
  const updatePoster = (changes: Partial<ProjectSettings["poster"]>) => {
    onSettingsChange((current) => ({
      ...current,
      poster: { ...current.poster, ...changes },
    }));
  };

  const updatePrint = (changes: Partial<ProjectSettings["print"]>) => {
    onSettingsChange((current) => ({
      ...current,
      print: { ...current.print, ...changes },
    }));
  };

  const updateGuides = (changes: Partial<ProjectSettings["print"]["cuttingLines"]>) => {
    onSettingsChange((current) => ({
      ...current,
      print: {
        ...current.print,
        cuttingLines: { ...current.print.cuttingLines, ...changes },
      },
    }));
  };

  return (
    <aside className="settings-panel" aria-label={t("settings.poster")}>
      <SourceCard image={image} onReplace={onReplace} />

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
                onChange={(widthCm) => updatePoster({ widthMm: widthCm * 10, heightMm: null })}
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
                onChange={(heightCm) => updatePoster({ widthMm: null, heightMm: heightCm * 10 })}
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
          onChange={(orientation) => onSettingsChange((current) => ({ ...current, orientation }))}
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
