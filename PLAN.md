# Personal Rasterbator — Implementation Plan

For the interface structure, visual language, accessibility, and motion behavior, see [DESIGN.md](./DESIGN.md). For the complete journey from image import through PDF generation, see [USER_FLOW.md](./USER_FLOW.md).

## 1. Goal

Build a private, macOS-first desktop application whose primary purpose is to turn one local image into a printable mosaic distributed across multiple A4 pages. Keep the architecture portable so Windows and Linux support can be added later, but do not make those platforms release requirements for version 1.

The priority order is:

1. Open a local image.
2. Scale and divide it accurately across a configurable grid of A4 sheets.
3. Add a blank cutting margin to every sheet.
4. Draw cutting lines at the inner borders of that margin so each image tile can be trimmed and assembled.
5. Export the complete mosaic as a dimensionally correct, multi-page PDF.
6. Show an accurate preview of the sheets, margins, cutting lines, and assembled mosaic.
7. Keep visual effects out of version 1; they may be added only in a later release after the core mosaic workflow is proven.

The application should work entirely offline. Images never leave the computer.

## 2. Technology Choice

### Chosen stack: Tauri 2 + Rust + React/TypeScript

- **Desktop shell:** Tauri 2
- **Processing and PDF generation:** Rust
- **Primary target:** macOS for version 1, while avoiding unnecessary platform-specific processing code
- **UI:** React + TypeScript, Vite
- **Styling:** Tailwind CSS with a small set of reusable UI components
- **State:** Zustand or plain React state for the initial version
- **Rust image processing:** `image`
- **PDF generation:** `pdf-writer`, selected by the [Milestone 0 crate spike](./docs/spikes/0001-pdf-writer-selection.md) because it preserves exact physical coordinates and gives explicit control over sequential image resources
- **Native dialogs:** Tauri dialog plugin
- **Background work/progress:** Tauri commands plus events/channels

### Why this stack

- Image processing and PDF export stay local, so no backend or upload step is needed.
- Rust is well suited to memory-conscious, CPU-heavy image processing.
- Tauri produces a substantially smaller application than Electron.
- React/TypeScript makes the interactive preview and settings UI straightforward.
- The processing engine can be tested independently from the interface.

A pure web application would also be possible, but browser memory limits, large PDF generation, file handling, and long-running jobs would be less predictable.

## 3. Initial Product Scope

### MVP

- Import PNG, JPEG, and WebP images.
- Display source dimensions, aspect ratio, and estimated print resolution.
- Choose poster size by:
  - one decimal poster-width value measured in retained page widths, such as `1.3`; Rust derives rows from the oriented source aspect ratio, or
  - target width/height in centimeters.
- A4 portrait and landscape output.
- Always preserve the source aspect ratio. Version 1 provides no stretch or aspect-ratio unlock control; contain may add unused area and cover may crop instead.
- Alignment: center, top, bottom, left, and right where relevant.
- Original-image mosaic rendering as the only version 1 mode.
- Configurable blank cutting margins on every page, defaulting to 10 mm.
- Cutting lines drawn at the inner edge of the margins, around each image tile.
- Cutting-line controls: enabled by default with a 0.25 pt line, plus color and optional corner-marks-only style.
- Optional overlap/gutter for assembly; no overlap by default.
- Optional page labels placed only in the discarded margin area.
- Thumbnail preview of the complete tiled poster and a per-sheet cutting preview.
- PDF export with progress and cancellation.
- Optional lossy PDF compression toggle that caps raster output at 150 DPI, uses JPEG quality 60, and Flate-compresses page content streams.
- Remember the latest non-image settings locally.
- Entirely offline operation.
- English-only version 1 UI, with all user-facing strings routed through an internationalization layer so a toggleable Portuguese translation can be added without restructuring components.
- Warn when a project exceeds 100 pages and enforce a hard maximum of 400 pages.
- Local unsigned macOS builds for personal use.

### After MVP

- Toggleable Portuguese localization.
- Windows and Linux builds.
- Additional page sizes: Letter, Legal, A3, and custom dimensions.
- Grayscale, classic variable-size-circle halftone, ordered/Bayer dithering, and error-diffusion dithering.
- Multiple dot shapes: circle, square, diamond, and line.
- Multi-color/CMYK-like effects.
- Advanced assembly modes with configurable glue flaps and selective edge trimming.
- Borderless printer mode.
- Export individual page images.
- Save/load project files.
- Reorder or exclude pages.
- Printer ink-usage estimate.
- Shareable signed/notarized installers and automatic updates.

### Explicitly out of scope for MVP

- User accounts or cloud storage.
- Server-side image processing.
- Direct printer integration.
- Collaborative projects.
- A mobile version.
- Any visual effect, including grayscale or halftone output.
- Paper formats other than A4.
- Signed installers, notarization, and automatic updates.
- Windows and Linux release support.

## 4. User Flow

1. User launches the application and drops an image onto the import area.
2. The app decodes the image and shows its metadata and overall poster preview.
3. User chooses poster dimensions, orientation, cutting margin, cutting-line style, and optional overlap.
4. The preview updates using a lower-resolution render of the original image and shows exactly where every sheet must be cut.
5. The app displays:
   - final physical dimensions,
   - sheet count,
   - grid dimensions,
   - effective source DPI at final size,
   - a warning if expected print quality is low.
6. User clicks **Export PDF** and selects a destination.
7. Rust renders pages sequentially and reports progress.
8. The UI shows success with the output path and an option to reveal the file.

## 5. UX Layout

The detailed UI specification is maintained in [DESIGN.md](./DESIGN.md). At a high level, use a three-part desktop layout:

- **Top bar:** application title, open image, reset, export.
- **Left settings panel:** poster, A4 orientation, cutting margin/lines, and output controls.
- **Main canvas:** poster overview and per-sheet view with page boundaries, cutting lines, and zoom controls.
- **Bottom status area:** physical size, page count, effective DPI, warnings, and export progress.

The preview should distinguish:

- image tile retained after cutting,
- blank paper margin that will be discarded,
- cutting lines on the inner borders of that margin,
- overlap regions,
- physical page boundaries,
- cropped portions of the source image,
- page order.

The interface must remain usable with keyboard navigation, have labeled controls, visible focus states, and not use color as the only warning indicator.

## 6. Architecture

```text
rasterbator/
├── PLAN.md
├── README.md
├── package.json
├── src/                         # React/TypeScript UI
│   ├── app/
│   ├── components/
│   ├── features/
│   │   ├── import/
│   │   ├── layout/
│   │   ├── preview/
│   │   └── export/
│   ├── lib/
│   └── types/
├── src-tauri/
│   ├── Cargo.toml
│   ├── capabilities/
│   └── src/
│       ├── commands.rs          # Thin Tauri command boundary
│       ├── project.rs           # Shared settings/types
│       ├── geometry.rs          # Units, tile grid, margins, cutting lines, source crop
│       ├── imaging.rs           # Decode, orient, resize, color conversion
│       ├── render.rs            # Original-image per-page raster rendering
│       ├── pdf.rs               # PDF writer
│       └── error.rs
└── tests/
    └── fixtures/
```

### Separation of responsibilities

- **UI:** edits settings, presents previews, and reports job state.
- **Geometry engine:** is the single source of truth for all physical dimensions, page positions, image fitting, cutting margins, cutting lines, overlap, and assembly boundaries.
- **Renderer:** renders the original image one page at a time at the target output DPI. A future effect pipeline may be inserted here without changing geometry.
- **PDF writer:** creates pages in physical units and embeds each rendered page.

The preview and exporter must use the same geometry calculations. This prevents a preview that differs from the PDF.

## 7. Core Data Model

```ts
type ProjectSettings = {
  sourcePath: string;
  paper: {
    widthMm: number; // 210 for A4
    heightMm: number; // 297 for A4
    orientation: "portrait" | "landscape";
  };
  poster: {
    sizingMode: "page-grid" | "physical-size";
    widthPages: number; // decimal retained-page widths; Rust derives columns/rows
    columns: number; // canonical derived output
    rows: number; // canonical derived output
    widthMm?: number;
    heightMm?: number;
    fit: "contain" | "cover";
    horizontalAlign: "left" | "center" | "right";
    verticalAlign: "top" | "center" | "bottom";
  };
  print: {
    cuttingMarginMm: number;
    overlapMm: number;
    outputDpi: 150 | 200 | 300;
    compression: boolean; // optional lossy 150-DPI/JPEG-60 profile
    cuttingLines: {
      enabled: boolean;
      style: "full-border" | "corner-marks";
      widthPt: number;
      color: string;
    };
    pageLabels: boolean;
  };
};
```

Rust owns the canonical serializable equivalent. Generate or carefully mirror TypeScript types, and validate all values again at the Tauri command boundary.

## 8. Geometry and Rendering Rules

### Units

- Store physical values in millimeters in project settings.
- Perform geometry internally using `f64`.
- Convert to PDF points only at the PDF boundary:
  - `points = millimeters × 72 / 25.4`
- Convert to raster pixels only at render time:
  - `pixels = millimeters × DPI / 25.4`
- Use an explicit rounding policy and test edge cases to prevent one-pixel seams.

### Page tile, cutting margin, and cutting lines

Each PDF page consists of two distinct areas:

1. **Image tile:** the rectangular mosaic section retained after cutting.
2. **Cutting margin:** blank paper between the physical sheet edge and the image tile, intended to be discarded.

For a page with a uniform cutting margin:

- `tileWidth = paperWidth - 2 × cuttingMargin`
- `tileHeight = paperHeight - 2 × cuttingMargin`
- The default cutting rectangle is:
  - left: `x = cuttingMargin`
  - right: `x = paperWidth - cuttingMargin`
  - top: `y = cuttingMargin`
  - bottom: `y = paperHeight - cuttingMargin`
- Adjacent mosaic pages advance by:
  - `stepX = tileWidth - overlap`
  - `stepY = tileHeight - overlap`

The default **full-border** cutting style draws a thin vector rectangle exactly on the four inner borders of the cutting margin. The line should be rendered on the discarded-margin side where the PDF library permits, avoiding visible ink in the retained image. The optional **corner-marks** style draws short crop marks in the margin at the same four boundaries.

Cutting lines must be vector PDF graphics so they stay sharp and preserve their physical position independently of output DPI. They are enabled by default. Labels must remain in the discarded margin and must never overlap the tile or cutting lines.

The initial assembly behavior is a simple butt-joint mosaic with `overlap = 0`. If overlap is enabled, repeated image content must remain geometrically consistent across neighboring tiles; advanced glue-flap behavior can follow after MVP.

Reject settings where the cutting margin consumes the page, is too small to print the selected lines/labels reliably, or overlap is equal to/larger than the tile area.

### Image fitting

- **Contain:** show the entire image and permit unused poster area.
- **Cover:** fill the poster and crop overflow based on alignment.
- Always preserve the oriented source aspect ratio in version 1. Contain may add unused poster area and cover may crop overflow, but neither mode may stretch or squash the image.
- Apply EXIF orientation during decode before calculating dimensions.

### Page ordering

Use left-to-right, top-to-bottom order. Labels should use a clear format such as `Row 1 / Column 2` and optionally `Page 2 of 6`.

### Rendering strategy

- Decode the source once.
- Render preview images at a capped resolution and cache by settings hash.
- During PDF export, render pages sequentially rather than holding all full-resolution pages in memory.
- Reuse resized intermediate images where useful.
- Encode page images before adding them to the PDF.
- Remove temporary files after success, cancellation, or failure.
- Add a configurable internal memory ceiling and return a useful error instead of crashing.

For the original-image mode, the initial implementation may rasterize each page at output DPI. A later optimization can embed/clamp source regions more directly in the PDF to reduce file size and avoid unnecessary resampling.

## 9. Deferred Visual Effects

Visual effects are not part of version 1. The original image is the only rendering mode. When effects are considered for a later release, the first effect should be deterministic and easy to test:

1. Map the poster to a grid of physical cells.
2. Sample average luminance from the image region represented by each cell.
3. Convert luminance to ink coverage:
   - `coverage = invert ? luminance : 1 - luminance`
4. Calculate circle radius so its area approximates the requested coverage:
   - `radius = sqrt(coverage) × maximumRadius`
5. Draw the circle at the cell center using the selected foreground color.
6. Fill unpainted space with the selected background color.

Use area or box sampling rather than a single pixel to reduce aliasing. Keep the cell grid anchored to the complete poster, not restarted on every page, so dots align at page seams.

The implementation should define what happens when a dot intersects a page boundary: each page draws its clipped portion from the same poster-space dot, guaranteeing continuity after assembly.

## 10. Tauri Command Surface

Keep commands small and typed:

- `open_image(path) -> ImageMetadata`
- `render_preview(settings, max_width, max_height) -> PreviewResult`
- `calculate_layout(settings) -> LayoutSummary`
- `export_pdf(settings, destination, job_id) -> ExportResult`
- `cancel_export(job_id)`
- `reveal_in_file_manager(path)`

Long-running commands emit progress events containing job ID, completed pages, total pages, and current phase. Ignore stale preview responses by assigning each preview request an incrementing ID.

Security constraints:

- Grant only required Tauri capabilities.
- Do not expose arbitrary shell execution.
- Treat paths and imported files as untrusted input.
- Enforce file-size, decoded-dimension, and page-count limits.
- Detect decompression-bomb-like images before allocating full buffers where possible.
- Warn above 100 pages and reject exports above the 400-page hard limit.
- Write to a temporary output and atomically rename it when complete, avoiding corrupt final PDFs.

## 11. PDF Output Requirements

The tiled mosaic and cutting system are the complete version 1 output. Future effects must be built on top of this proven pipeline and must not change its geometry.

- Correct A4 physical page dimensions.
- One contiguous mosaic tile per page, mapped from one common poster coordinate system.
- Preserve selected orientation.
- Reserve the configured blank cutting margin around every tile.
- Draw cutting lines by default at all four inner borders of the cutting margin.
- Render full-border cutting lines and corner crop marks as vector graphics, not pixels baked into the image.
- Keep cutting lines out of the retained tile as much as the PDF drawing model allows.
- Respect optional overlap while maintaining exact image continuity between neighboring pages.
- Place optional page labels only in the discarded margin, without crossing a cutting line or covering poster content.
- Add basic metadata: title, creator, and creation date.
- Produce PDFs that open correctly in macOS Preview, Chrome, and Adobe Acrobat Reader.
- Do not silently scale to printer margins; include a short print instruction in the app telling users to print at **Actual size / 100%**.

Before committing to a PDF crate, build a spike that exports a known test pattern and physically verifies its dimensions with a PDF inspector and at least one printed sheet.

## 12. Error Handling

Use user-facing, actionable errors for:

- unsupported/corrupt image,
- image dimensions too large,
- invalid cutting margin or overlap,
- excessive page count,
- insufficient disk space,
- destination not writable,
- export cancellation,
- PDF encoding failure.

Rust errors should have stable codes plus human-readable messages. Avoid exposing internal stack traces in the UI, but make diagnostic details available in a local log.

## 13. Performance Targets

Initial targets on a typical modern laptop:

- UI remains responsive during all processing.
- Preview refresh starts within 150 ms after a setting change debounce.
- Preview generation completes within 1 second for common images.
- A 3 × 3 poster at 300 DPI exports without exceeding roughly 500 MB of resident memory.
- Export progress is updated at least once per completed page.
- Cancellation is honored between page/chunk operations.

These are engineering targets, not release guarantees; benchmark them with large fixtures.

## 14. Testing Strategy

### Rust unit tests

- millimeter/point/pixel conversion,
- page grid and overlap calculations,
- contain/cover fitting,
- all alignments,
- page-to-source coordinate mapping,
- EXIF orientation,
- seam continuity across adjacent pages,
- 100-page warning and 400-page hard-limit behavior,
- invalid setting validation.

### Golden-image tests

Render small deterministic fixtures and compare against approved outputs with a small pixel tolerance:

- checkerboard,
- gradients,
- odd image dimensions,
- transparent PNG,
- extreme portrait and landscape ratios,
- source details crossing page boundaries.

### PDF integration tests

- expected page count,
- exact page dimensions,
- valid/openable PDF structure,
- content present on every page,
- cutting-margin dimensions and cutting-line coordinates,
- full-border and corner-mark cutting styles,
- cutting lines enabled/disabled,
- labels confined to the discarded margin,
- cancellation leaves no final partial file.

### Frontend tests

- settings validation,
- image import states,
- dimension/page-count calculations displayed correctly,
- stale preview result rejection,
- export progress and cancellation,
- keyboard and accessibility checks.

### Manual release checks

- macOS smoke tests on the development machine.
- Print a calibration ruler at 100% and verify its physical size.
- Measure cutting lines from the physical paper edges and verify they match the configured margin.
- Cut and assemble at least one original-image 2 × 2 output to inspect tile order, trimming accuracy, and seam alignment.

## 15. Implementation Milestones

### Milestone 0 — Technical spikes

- Scaffold Tauri 2, React, and TypeScript.
- Confirm image decoding and EXIF handling.
- Export a one-page and four-page A4 original-image mosaic PDF.
- Add vector cutting lines at the exact inner borders of a known margin.
- Verify page, tile, margin, and cutting-line dimensions plus PDF viewer compatibility.
- Benchmark sequential page rendering at 150 and 300 DPI.
- Finalize the PDF crate based on results.

**Exit criterion:** a test image exports as a dimensionally correct 2 × 2 A4 mosaic PDF whose printed cutting lines measure exactly the configured distance from each paper edge.

### Milestone 1 — Geometry engine

- Implement project settings and validation.
- Implement physical-unit conversions.
- Implement page grid, cutting margins, cutting-line coordinates, overlap, fitting, alignment, and tile mapping.
- Add comprehensive unit tests.

**Exit criterion:** geometry tests cover normal and boundary cases.

### Milestone 2 — Basic UI and image import

- Build import/drop zone and native file picker.
- Display metadata and quality warnings.
- Build poster, A4 orientation, cutting-margin, and cutting-line controls.
- Route user-facing strings through an English translation catalog rather than hard-coding copy in components.
- Persist non-sensitive preferences.

**Exit criterion:** users can configure a valid poster without exporting it.

### Milestone 3 — Preview

- Implement poster overview plus a per-sheet preview.
- Overlay physical page edges, tile boundaries, blank cutting margins, cutting lines, and overlap.
- Add zoom/pan and page labels.
- Add debounced background preview rendering and cache.

**Exit criterion:** the preview reflects the geometry engine, clearly shows where to cut each sheet, and stays responsive.

### Milestone 4 — Mosaic PDF export and cutting system

- Implement sequential original-image tile rendering.
- Add blank cutting margins and vector cutting lines at every inner margin border.
- Add full-border and corner-mark styles, labels, and optional overlap.
- Add PDF metadata, progress, cancellation, temporary-file safety, and reveal-file action.
- Print, cut, and assemble a 2 × 2 acceptance fixture.

**Exit criterion:** an original image can be exported, physically cut along the guides, and assembled into an accurate mosaic with continuous seams. This is the primary product milestone.

### Milestone 5 — Hardening and local macOS packaging

- Test pathological files and resource limits.
- Improve accessibility and error copy.
- Add application icons and unsigned local macOS packaging.
- Add CI for formatting, linting, tests, and macOS release builds.
- Keep signing, notarization, auto-update, Windows, and Linux packaging deferred until distribution is needed.

**Exit criterion:** a reproducible unsigned macOS build passes the release checklist on the development Mac.

## 16. Development Standards

- Rust: `cargo fmt`, `cargo clippy`, and unit/integration tests in CI.
- TypeScript: strict mode, ESLint, formatter, and component tests.
- Route user-facing UI strings through translation keys; ship English in version 1 and reserve Portuguese as a later toggleable locale.
- Avoid processing logic in React components.
- Do not duplicate geometry formulas in TypeScript; request canonical layout results from Rust or share generated data contracts.
- Add fixtures intentionally; do not commit personal imported images.
- Keep generated PDFs, temporary renders, and build outputs out of Git.
- Commit lockfiles for reproducible desktop builds.

## 17. Definition of Done for Version 1

Version 1 is complete when a user can import a supported image on macOS and export it unchanged as a dimensionally correct, multi-page A4 mosaic PDF while offline. Every sheet must contain the correct image tile, a configurable blank cutting margin, and sharp cutting lines at the inner borders of that margin. The preview must show the same boundaries as the PDF. After printing at 100%, the pages must be easy to trim and must pass the physical 2 × 2 assembly test with correct tile order and continuous seams. No grayscale, halftone, or other visual effects are required. The export must warn above 100 pages, reject projects above 400 pages, remain within the memory target, show progress, and support cancellation. A reproducible unsigned local macOS build and an English UI prepared for later toggleable Portuguese localization complete the release.

## 18. Confirmed Product Decisions

1. **Target platform:** macOS first. Preserve reasonable code portability, but Windows and Linux are not version 1 release targets.
2. **Paper format:** A4 only for version 1. Keep physical dimensions modeled cleanly so other formats can be introduced later.
3. **Effects:** no effects in version 1; export only the original image mosaic.
4. **Page limits:** warn above 100 pages and enforce a hard limit of 400 pages.
5. **Distribution:** personal local use through unsigned macOS builds. Defer signing, notarization, sharing-focused installers, and auto-update.
6. **Localization:** ship English first. Use translation keys from the beginning so Portuguese can later be added as a toggleable locale.
7. **Image proportions:** preserve the oriented source aspect ratio for every MVP sizing and fit mode. Physical width and height remain linked; cropping or unused area replaces distortion.
