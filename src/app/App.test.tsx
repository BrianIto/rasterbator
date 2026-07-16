import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DesktopAdapter } from "../lib/desktop";
import type { ImageMetadata, LayoutSummary } from "../types/contracts";
import { App } from "./App";

const image: ImageMetadata = {
  path: "/tmp/checker.png",
  filename: "checker.png",
  widthPx: 2400,
  heightPx: 1600,
  format: "PNG",
  fileSizeBytes: 1_000_000,
  previewDataUrl: "data:image/png;base64,",
};

const layout: LayoutSummary = {
  paperWidthMm: 210,
  paperHeightMm: 297,
  tileWidthMm: 190,
  tileHeightMm: 277,
  posterWidthMm: 380,
  posterHeightMm: 554,
  linkedWidthMm: 380,
  linkedHeightMm: 554,
  imageRect: { x: 0, y: 150, width: 380, height: 254 },
  columns: 2,
  rows: 2,
  pageCount: 4,
  effectiveSourceDpi: 160,
  pageCountWarning: false,
  quality: "good",
  pages: [0, 1, 2, 3].map((index) => ({
    index,
    row: Math.floor(index / 2),
    column: index % 2,
    label: `Page ${index + 1}`,
    posterRect: {
      x: (index % 2) * 190,
      y: Math.floor(index / 2) * 277,
      width: 190,
      height: 277,
    },
    imageRectOnPage: null,
    sourceCropPx: null,
  })),
};

function fakeDesktop(): DesktopAdapter {
  return {
    chooseImage: () => Promise.resolve("/tmp/checker.png"),
    openImage: () => Promise.resolve(image),
    calculateLayout: () => Promise.resolve(layout),
    choosePdfDestination: () => Promise.resolve("/tmp/checker.pdf"),
    exportPdf: () => Promise.resolve({ destination: "/tmp/checker.pdf", pageCount: 4 }),
    onFileDrop: () => Promise.resolve(() => undefined),
  };
}

beforeEach(() => window.localStorage.clear());

describe("App", () => {
  it("presents the private image import entry point", () => {
    render(<App desktop={fakeDesktop()} />);

    expect(screen.getByRole("button", { name: "Choose image" })).toBeInTheDocument();
    expect(screen.getByText("Processed entirely on this Mac.")).toBeInTheDocument();
    expect(screen.getByText(/PNG, JPEG, or WebP/)).toBeInTheDocument();
  });

  it("loads an image and displays canonical layout data", async () => {
    const user = userEvent.setup();
    render(<App desktop={fakeDesktop()} />);

    await user.click(screen.getByRole("button", { name: "Choose image" }));

    await waitFor(() => expect(screen.getByText("2 × 2 sheets")).toBeInTheDocument());
    expect(screen.getAllByText("checker.png")).toHaveLength(2);
    expect(screen.getByText("380 × 554 mm")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Preview" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sheet" }));
    expect(screen.getByText("Page 1 of 4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Fit preview" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Physical size" }));
    expect(screen.getByText("Source aspect ratio locked")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Width (cm)" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Height (cm)" })).toBeInTheDocument();
  });

  it("accepts one decimal poster width and leaves row derivation to Rust", async () => {
    const user = userEvent.setup();
    const desktop = fakeDesktop();
    const calculateLayout = vi.fn(desktop.calculateLayout);
    desktop.calculateLayout = calculateLayout;
    render(<App desktop={desktop} />);

    await user.click(screen.getByRole("button", { name: "Choose image" }));
    await screen.findByText("2 × 2 sheets");
    const widthPages = screen.getByRole("spinbutton", { name: "Poster width (pages)" });
    await user.clear(widthPages);
    await user.type(widthPages, "1.3");

    await waitFor(() => {
      const poster = calculateLayout.mock.lastCall?.[1].poster;
      expect(poster?.widthPages).toBe(1.3);
    });
  });

  it("exports through the native destination and Rust adapter", async () => {
    const user = userEvent.setup();
    const desktop = fakeDesktop();
    const exportPdf = vi.fn(desktop.exportPdf);
    desktop.exportPdf = exportPdf;
    render(<App desktop={desktop} />);

    await user.click(screen.getByRole("button", { name: "Choose image" }));
    await screen.findByText("2 × 2 sheets");
    await user.click(screen.getByRole("switch", { name: "Compression" }));
    expect(screen.getByText(/maximum 150 DPI and JPEG quality 60/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Export PDF" }));

    await screen.findByText("PDF exported: 4 pages");
    expect(exportPdf.mock.lastCall?.[0]).toEqual(image);
    expect(exportPdf.mock.lastCall?.[1].print.compression).toBe(true);
    expect(exportPdf.mock.lastCall?.[2]).toBe("/tmp/checker.pdf");
  });

  it("sends settings changes to Rust and remembers non-image preferences", async () => {
    const user = userEvent.setup();
    const desktop = fakeDesktop();
    const calculateLayout = vi.fn(desktop.calculateLayout);
    desktop.calculateLayout = calculateLayout;
    render(<App desktop={desktop} />);

    await user.click(screen.getByRole("button", { name: "Choose image" }));
    await screen.findByText("2 × 2 sheets");
    await user.click(screen.getByRole("button", { name: "Landscape" }));

    await waitFor(() => {
      const latestSettings = calculateLayout.mock.lastCall?.[1];
      expect(latestSettings?.orientation).toBe("landscape");
    });
    const saved = window.localStorage.getItem("rasterbator.settings.v1");
    expect(saved).toContain('"orientation":"landscape"');
    expect(saved).not.toContain("checker.png");
  });
});
