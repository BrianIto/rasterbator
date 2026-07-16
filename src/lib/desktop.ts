import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import type {
  AppError,
  ExportResult,
  ImageMetadata,
  LayoutSummary,
  ProjectSettings,
} from "../types/contracts";

export type DesktopAdapter = {
  chooseImage(): Promise<string | null>;
  openImage(path: string): Promise<ImageMetadata>;
  calculateLayout(image: ImageMetadata, settings: ProjectSettings): Promise<LayoutSummary>;
  choosePdfDestination(filename: string): Promise<string | null>;
  exportPdf(
    image: ImageMetadata,
    settings: ProjectSettings,
    destination: string,
  ): Promise<ExportResult>;
  onFileDrop(callback: (paths: string[]) => void): Promise<() => void>;
};

export const tauriDesktop: DesktopAdapter = {
  async chooseImage() {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
    });
    return typeof selected === "string" ? selected : null;
  },
  openImage(path) {
    return invoke<ImageMetadata>("open_image", { path });
  },
  calculateLayout(image, settings) {
    return invoke<LayoutSummary>("calculate_layout", {
      request: {
        sourceWidthPx: image.widthPx,
        sourceHeightPx: image.heightPx,
        settings,
      },
    });
  },
  async choosePdfDestination(filename) {
    return save({
      defaultPath: filename,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
  },
  exportPdf(image, settings, destination) {
    return invoke<ExportResult>("export_pdf", {
      request: { sourcePath: image.path, destination, settings },
    });
  },
  async onFileDrop(callback) {
    if (!("__TAURI_INTERNALS__" in window)) return () => undefined;
    return getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === "drop") callback(event.payload.paths);
    });
  },
};

export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error) {
    return (error as AppError).message;
  }
  return String(error);
}
