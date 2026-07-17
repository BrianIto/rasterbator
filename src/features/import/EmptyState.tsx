import { RiImageAddLine, RiShieldCheckLine } from "@remixicon/react";
import { t } from "../../lib/i18n";

type Props = {
  loading: boolean;
  error: string | null;
  onChoose(): void;
};

export function EmptyState({ loading, error, onChoose }: Props) {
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
