# Personal Rasterbator — UI Design Plan

This document defines the version 1 interface for the macOS-first desktop app described in [PLAN.md](./PLAN.md). The UI should make importing, previewing, configuring, and exporting an A4 mosaic feel obvious while keeping the image and print preview visually dominant.

## 1. Design Principles

1. **Graphics first:** the imported image and page preview receive most of the window. Controls remain quiet until needed.
2. **One clear workflow:** import → size → inspect → export. Avoid modes, effects, and advanced controls that are outside version 1.
3. **Progressive disclosure:** show common settings immediately; place cutting-line styling, overlap, and labels in expandable sections.
4. **Direct feedback:** every valid setting change updates dimensions and preview after a short debounce.
5. **Print confidence:** distinguish paper, discarded margin, retained image, cutting lines, overlap, and page order without relying only on color.
6. **Native-feeling restraint:** use a subtle Apple-inspired liquid-glass treatment for app chrome, not over the artwork or printed-page content.
7. **Accessible motion:** animation clarifies changes and hierarchy; it must never delay work or become decorative noise.

## 2. Primary Window

### Recommended sizing

- Minimum window: `1024 × 700 px`.
- Comfortable default: `1280 × 820 px`.
- Preserve usability when maximized or resized.
- At narrow widths, collapse the settings panel into a temporary glass drawer rather than shrinking the preview excessively.

### Layout

```text
┌──────────────────────────────────────────────────────────────────┐
│  App title / file       Reset       Preview mode      Export PDF │  Top bar
├───────────────┬──────────────────────────────────────────────────┤
│               │                                                  │
│  Settings     │              Poster / Sheet Preview              │
│  280–320 px   │              Flexible, visually dominant         │
│               │                                                  │
├───────────────┴──────────────────────────────────────────────────┤
│  3 × 2 sheets · 570 × 554 mm · 118 DPI              Warnings     │  Status bar
└──────────────────────────────────────────────────────────────────┘
```

- **Top bar:** image identity and global actions only.
- **Settings panel:** narrow, scrollable, and grouped by task.
- **Preview canvas:** at least 65% of the useful window area whenever possible.
- **Status bar:** one-line output summary, warnings, and export progress.
- Keep app chrome translucent, but render the preview workspace and sheets on stable opaque surfaces so colors and boundaries remain trustworthy.

## 3. Core User Flow

### Empty state

Center a single import target in the preview area:

- large image icon,
- **Choose image** primary button,
- “or drop a PNG, JPEG, or WebP here,”
- short privacy note: “Processed entirely on this Mac.”

The full window may accept drag-and-drop. When a supported file is dragged over it, softly highlight the canvas and change the message to **Drop to open**. Unsupported files produce a concise inline error without replacing the current project.

### Configured state

After import:

1. Fit the assembled-poster overview into the canvas.
2. Reveal the settings and status summary.
3. Show the source filename and dimensions in the top bar.
4. Keep **Export PDF** visible at all times.
5. Update the preview without changing the user’s zoom or pan unless the grid dimensions change substantially.

### Export flow

1. User selects **Export PDF**.
2. Run final validation before opening the save dialog.
3. Show export progress in the status bar and in the export button.
4. Change the primary action to **Cancel export** while rendering.
5. On success, show a compact glass notification with **Reveal in Finder**.
6. On cancellation or failure, preserve all project settings and the preview.

## 4. Top Bar

Use a compact `52–56 px` translucent toolbar.

### Left

- Small app mark and **Rasterbator**.
- Current filename beneath or beside the title when space allows.
- Clicking the filename may expose **Choose another image**; do not turn this into a project-file menu in version 1.

### Center/right

- **Open image** icon button.
- **Reset settings** icon button, with confirmation only if settings differ from defaults.
- Segmented preview switch: **Poster** / **Sheet**.
- **Export PDF** filled primary button.

Use text labels for the primary actions. Icons may supplement labels but must not be the sole communication where an action is unfamiliar.

## 5. Settings Panel

Order controls by user intent, not internal data structure.

### Image

A compact source card showing:

- thumbnail,
- dimensions in pixels,
- aspect ratio,
- file type,
- **Replace** action.

Do not include image editing or effects.

### Poster size

Use a segmented control:

- **Sheets** — one numeric **Poster width (pages)** field that accepts decimal values such as `1.3`. Derive rows automatically from the oriented source aspect ratio; do not expose an independent row control.
- **Physical size** — width and height in centimeters.

Behavior:

- Preserve the source aspect ratio at all times in version 1.
- Keep width and height permanently linked and show a linked-chain indicator; do not offer an unlink/stretch control.
- Use direct numeric entry plus stepper buttons.
- Display the calculated sheet count immediately.
- Show a non-blocking warning above 100 pages.
- Reject values producing more than 400 pages and explain the limit beside the field.

### A4 paper

- Fixed format label: **A4 — 210 × 297 mm**.
- Orientation control with visual portrait and landscape options.
- Do not show a disabled paper-size dropdown; A4 is the only version 1 format.

### Image fit

- **Contain** / **Cover** segmented control with small diagrams.
- Show horizontal or vertical alignment controls only when that axis can crop or leave space.
- Keep labels plain: **Left, Center, Right** and **Top, Center, Bottom**.

### Cutting and assembly

Show common controls first:

- Cutting margin, default `10 mm`.
- Cutting lines toggle, enabled by default.

Under **More cutting options**:

- line style: full border / corner marks,
- line width,
- line color,
- overlap,
- page labels.

Include one short contextual explanation:

> The blank margin is discarded. Cut on the inner guide to keep each image tile.

Avoid a separate help modal for this core concept; the sheet preview should demonstrate it directly.

### Output

- Output DPI: 150 / 200 / 300.
- **Compression** toggle, off by default, with explicit lossy copy: maximum 150 DPI and JPEG quality 60.
- Estimated effective source DPI and quality label.
- Print reminder: **Print the PDF at Actual size / 100%.**

Do not ask for the destination until export.

## 6. Preview Canvas

### Workspace

- Use a neutral, slightly textured or subtly tinted background—not transparency—behind the sheets.
- Fit the complete poster into the available preview workspace by default, preserving its aspect ratio and requiring no preview scrolling. Keep settings scrolling independent from the canvas.
- Provide zoom out, percentage, zoom in, and fit controls in a floating glass control at the lower-right.
- Support trackpad pinch, `⌘+` / `⌘−`, and `⌘0` to fit.
- Support pan by trackpad/two-finger scroll; optionally allow Space + drag.

### Poster view

Show the assembled output as one composition:

- image remains the strongest element,
- thin page boundaries overlay the image,
- subtle gaps between sheets only when useful for comprehension,
- optional row/column labels remain legible but quiet,
- cropped or unused poster regions use a hatch/neutral treatment.

Selecting a page transitions to **Sheet** view for that page.

### Sheet view

Display one physical A4 sheet at a realistic aspect ratio:

- paper edge with a soft shadow,
- blank discarded margin,
- retained image tile,
- sharp inner cutting line,
- overlap shown with a light hatch and boundary,
- page label positioned in the discarded margin,
- adjacent-page navigation.

Add a small legend only when overlap or additional overlays are visible. Boundary patterns and labels must reinforce color differences.

### Preview fidelity

- Preview geometry must come from the Rust layout result used by export.
- Do not visually “improve” line placement independently in CSS.
- Clearly label the preview as scaled; physical measurements in the status bar remain canonical.
- Keep glass effects outside the page representation so users do not mistake UI effects for PDF output.

## 7. Status and Validation

### Status bar

Default summary:

- grid, such as `3 × 2 sheets`,
- final assembled size,
- total page count,
- effective source DPI,
- quality state.

Use separators and keep the line scannable. Clicking a warning focuses the related setting.

### Validation hierarchy

- **Inline field error:** invalid or impossible value.
- **Status warning:** low DPI or more than 100 pages; export remains available.
- **Blocking message:** over 400 pages, invalid margin/overlap, unreadable image, or unwritable destination.
- Preserve valid user input whenever possible and state how to fix the problem.

Warnings require an icon and text, not color alone.

## 8. Visual Language

### Color

Use semantic tokens rather than hard-coded colors. Suggested light appearance:

- app background: cool neutral gray,
- glass surface: translucent white with a subtle cool tint,
- solid surface: near-white,
- primary text: near-black,
- secondary text: neutral gray,
- accent: restrained macOS-like blue,
- warning: amber,
- error: red,
- cutting guide default: dark neutral.

Dark appearance may be added if it does not compromise preview accuracy. The paper and discarded margin should still read clearly as physical white paper.

### Liquid glass

Use liquid glass selectively for:

- top bar,
- settings panel background,
- floating zoom control,
- compact popovers and notifications,
- status bar.

Suggested treatment:

- translucent layered background,
- `backdrop-filter` blur and saturation where supported,
- 1 px light edge/highlight,
- very soft inner highlight and outer shadow,
- `14–18 px` corner radius for floating surfaces,
- subtle accent tint only for selected or primary controls.

Provide an opaque fallback when blur is unavailable, performance is degraded, increased contrast is enabled, or transparency is reduced. Never layer multiple blurred panes over each other unnecessarily.

### Typography

- Prefer the system font stack (`-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, sans-serif).
- Base size: `13–14 px` for desktop controls.
- Use medium weight for labels and semibold for section headings.
- Use tabular numerals for dimensions, DPI, page counts, and progress.
- Keep headings compact; avoid oversized marketing typography in the working interface.

### Spacing and shape

- Base spacing unit: `4 px`.
- Typical control gaps: `8 px`.
- Section gaps: `20–24 px`.
- Minimum interactive target: `32 × 32 px`; prefer `36 px` for toolbar buttons.
- Form control radius: `8–10 px`.
- Avoid excessive cards. Sections separated by spacing and hairlines are quieter than nested containers.

## 9. Icons

Use **Remix Icons** through `@remixicon/react`.

Suggested mappings:

- open/replace image: `RiImageAddLine`,
- export: `RiFilePdf2Line`,
- reset: `RiRestartLine`,
- poster preview: `RiLayoutGridLine`,
- sheet preview: `RiFileLine`,
- zoom: `RiZoomInLine`, `RiZoomOutLine`, `RiFullscreenLine`,
- chain dimensions: `RiLink`, `RiLinkUnlink`,
- warning/error: `RiAlertLine`, `RiErrorWarningLine`,
- success: `RiCheckboxCircleLine`,
- reveal in Finder: `RiFolderOpenLine`,
- settings disclosure: `RiArrowDownSLine`.

Use the outlined family by default and filled variants only for selected states. Normalize icon size and stroke appearance visually. Every icon-only control needs an accessible name and tooltip.

## 10. Motion

Use `motion` with imports from `motion/react`. Motion should communicate continuity and state—not imitate physical liquid constantly.

### Motion recipes

- **Panel/detail disclosure:** opacity + `8 px` vertical movement, `160–220 ms`.
- **Poster ↔ sheet transition:** shared layout transition using `layoutId` where practical, `220–320 ms` spring.
- **Settings-driven grid changes:** animate sheet position/size with layout animations; crossfade image renders only when a new preview is ready.
- **Drag-over state:** scale import target to `1.01` with a soft border glow.
- **Progress:** smooth determinate width updates; no looping animation once exact progress is known.
- **Success notification:** short fade/slide in, then remain long enough to interact; do not auto-dismiss while hovered or focused.
- **Buttons:** minimal press scale (`0.98–0.99`) and no exaggerated bounce.

### Rules

- Respect `prefers-reduced-motion` with `useReducedMotion` and reduce transitions to short fades or immediate state changes.
- Keep most interactions below `300 ms`.
- Do not animate the cutting-line coordinates independently of the image tile.
- Do not blur or distort the image during settings updates.
- Preview requests may be debounced, but controls must respond visually immediately.
- Avoid perpetual shimmer, floating panels, or decorative background movement.

## 11. Accessibility and Input

- Full keyboard navigation with a logical order from top bar → settings → preview → status.
- Visible focus rings with sufficient contrast on glass and opaque surfaces.
- Native labels for every form control and descriptive validation associations.
- Tooltips supplement accessible names; they do not replace them.
- Segmented controls expose selection semantics correctly.
- Announce image-load success, validation failures, export progress milestones, cancellation, and completion through an appropriate live region.
- Support reduced transparency/increased contrast with solid surfaces and stronger borders.
- Ensure text and controls meet WCAG AA contrast in every supported appearance.
- Use text, shape, pattern, and icons in addition to color for print regions and warnings.

## 12. Responsive Behavior

- **≥ 1180 px:** persistent `280–320 px` settings panel.
- **1024–1179 px:** narrower settings panel and condensed toolbar labels where still understandable.
- **Below the minimum comfortable width:** settings become a slide-over glass drawer; the preview remains visible behind an unobtrusive scrim.
- The export action must remain accessible without scrolling the settings panel.
- Long English strings and future Portuguese strings must wrap without clipping; do not encode fixed widths around current copy.

## 13. Empty, Loading, and Error States

- Use a lightweight skeleton only for image metadata/thumbnail decoding.
- Keep the previous valid preview visible while generating the next one, with a subtle progress indicator outside the artwork.
- On preview failure, preserve settings and offer **Try again**.
- On corrupt/unsupported image import, explain supported formats and keep the prior image if one exists.
- When no destination is writable, explain the issue and let the user choose another location.
- Cancellation returns the interface to the configured state with no alarming error styling.

## 14. Component Outline

```text
AppShell
├── TopBar
│   ├── FileIdentity
│   ├── PreviewModeControl
│   └── ExportButton
├── SettingsPanel
│   ├── SourceImageSummary
│   ├── PosterSizeSection
│   ├── A4PaperSection
│   ├── ImageFitSection
│   ├── CuttingSection
│   └── OutputSection
├── PreviewWorkspace
│   ├── EmptyImportState | PosterPreview | SheetPreview
│   ├── PreviewLegend
│   └── ZoomControls
├── StatusBar
└── ToastRegion
```

Keep geometry and processing out of these components. Components receive canonical layout data and expose user intent through typed callbacks.

## 15. Version 1 Design Acceptance Checklist

- A first-time user can import an image and identify the export action without instruction.
- Image/preview occupies most of the primary window.
- A4, orientation, grid, margin, and cutting behavior are understandable without opening a help page.
- Poster and sheet previews clearly distinguish paper, discarded margin, retained image, cutting line, and overlap.
- The interface contains no visual-effect or alternate-paper controls.
- More than 100 pages displays a warning; more than 400 blocks export with a clear correction path.
- Export progress, cancellation, success, and failure are visible without taking over the window.
- Glass styling never changes the perceived output or harms text contrast.
- Motion uses `motion/react`, respects reduced-motion preferences, and does not delay input.
- Icons come from Remix Icons and icon-only controls have labels/tooltips.
- UI strings use translation keys and layouts tolerate future Portuguese copy.
- The full flow is keyboard-accessible and remains usable at `1024 × 700 px`.
