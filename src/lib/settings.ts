import type { ProjectSettings } from "../types/contracts";

export const defaultSettings: ProjectSettings = {
  orientation: "portrait",
  poster: {
    sizingMode: "page-grid",
    widthPages: 2,
    columns: 2,
    rows: 2,
    widthMm: 600,
    heightMm: null,
    fit: "contain",
    horizontalAlign: "center",
    verticalAlign: "center",
  },
  print: {
    cuttingMarginMm: 10,
    overlapMm: 0,
    outputDpi: 150,
    compression: false,
    cuttingLines: {
      enabled: true,
      style: "full-border",
      widthPt: 0.25,
      color: "#262626",
    },
    pageLabels: false,
  },
};

const storageKey = "rasterbator.settings.v1";

export function loadSettings(): ProjectSettings {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (!saved) return structuredClone(defaultSettings);
    const parsed = JSON.parse(saved) as Partial<ProjectSettings>;
    return {
      ...structuredClone(defaultSettings),
      ...parsed,
      poster: { ...defaultSettings.poster, ...parsed.poster },
      print: {
        ...defaultSettings.print,
        ...parsed.print,
        cuttingLines: {
          ...defaultSettings.print.cuttingLines,
          ...parsed.print?.cuttingLines,
        },
      },
    };
  } catch {
    return structuredClone(defaultSettings);
  }
}

export function saveSettings(settings: ProjectSettings): void {
  window.localStorage.setItem(storageKey, JSON.stringify(settings));
}
