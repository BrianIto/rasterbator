# Personal Rasterbator — User Flow

This document describes the version 1 journey from selecting an image to generating a printable rasterbation: an original-image mosaic split across multiple A4 PDF pages. Visual effects and alternative paper formats are outside version 1.

Related documents: [Implementation Plan](./PLAN.md) · [UI Design Plan](./DESIGN.md)

## 1. Primary Flow

```text
Launch app
  ↓
Choose or drop an image
  ↓
Validate and decode image
  ↓
Show the initial poster preview, image information, and dimension controls
  ↓
Configure A4 orientation and image fit
  ↓
Configure cutting margins, guides, overlap, and labels
  ↓
Inspect poster and individual-sheet previews
  ↓
Review dimensions, page count, and effective DPI
  ↓
Export PDF
  ↓
Choose destination
  ↓
Generate pages with progress and cancellation
  ↓
Export complete → Reveal PDF in Finder
  ↓
Print at Actual size / 100%
```

## 2. Step-by-Step Journey

### Step 1 — Launch

The app opens to a minimal import screen.

The user sees:

- **Choose image** as the primary action,
- a drag-and-drop area occupying fully screen (anywhere the user drops, it works, also works if there's any other process running but, it should show a "Are you sure?" message),
- supported formats: PNG, JPEG, and WebP,
- the privacy message: **Processed entirely on this Mac.**

No poster settings are required before an image is selected.

### Step 2 — Select an image

The user either:

- clicks **Choose image** and uses the native macOS file picker, or
- drops an image anywhere on the import area.

The app immediately validates:

- file type,
- file readability,
- file size,
- encoded and decoded dimensions,
- resource limits.

The app applies EXIF orientation before calculating the layout.

#### Failure branch

If the image is unsupported, corrupt, or unsafe to decode:

1. Show a concise explanation.
2. State the supported formats or relevant limit.
3. Offer **Choose another image**.
4. Keep the previous image and settings if a project was already open.

### Step 3 — Preview and choose poster dimensions

After decoding, the app opens a single configuration screen. The assembled poster preview is the main visual focus and fits completely within the available canvas without scrolling, while the independently scrollable poster-dimension controls remain on the same screen.

The screen displays:

- the assembled poster preview (with grid lines separating tiles or pieces),
- source filename and thumbnail,
- source pixel dimensions and aspect ratio,
- default page grid,
- final physical dimensions,
- total sheet count,
- estimated effective source DPI.

Default settings:

- A4 portrait,
- permanently preserved image aspect ratio,
- original-image output,
- 10 mm cutting margin,
- full-border cutting guides enabled,
- 0.25 pt guide width,
- no overlap,
- output DPI selected from the application default,
- lossy PDF compression disabled by default.

On this same screen, the user chooses one sizing method.

#### Sheets mode

The user enters one decimal poster width measured in retained page widths, such as `1.3`. Rust derives the required columns and rows from the oriented source aspect ratio and A4 tile geometry; there is no independent row control.

The app calculates the assembled physical dimensions.

#### Physical-size mode

The user enters:

- target width or height in centimeters.

The app always preserves the oriented source aspect ratio, keeps width and height linked, and calculates the required A4 grid. Version 1 never stretches the image.

Every valid change updates:

- poster preview,
- page count,
- physical dimensions,
- effective source DPI.

#### Page-count rules

- At 100 pages or fewer, continue normally.
- Above 100 pages, show a warning about generation time, memory, paper, and ink.
- Above 400 pages, block generation and ask the user to reduce the poster dimensions.

### Step 4 — Configure paper and image fit

The user selects A4 orientation:

- portrait, or
- landscape.

A4 is fixed in version 1; no paper-format picker is shown.

The user selects image fitting:

- **Contain:** preserve the whole image and allow unused poster space.
- **Cover:** fill the complete poster and crop overflow.

Where relevant, the user may align the image horizontally or vertically. The preview shows cropping or unused space immediately.

### Step 5 — Configure cutting and assembly

The user sets the cutting margin, which defaults to 10 mm. The preview distinguishes:

- physical A4 paper,
- blank discarded margin,
- retained image tile,
- cutting guide,
- optional overlap.

Cutting guides are enabled by default. Under additional options, the user may choose:

- full-border or corner-mark guides,
- guide width and color,
- overlap amount,
- page labels in the discarded margin.

The app rejects settings when:

- the margin consumes the printable tile,
- overlap is equal to or larger than the tile,
- guides or labels cannot fit safely.

An inline message identifies the invalid setting and explains how to correct it.

### Step 6 — Inspect the result

The user switches between two previews.

#### Poster view

Shows:

- the complete assembled image,
- page grid and order,
- cropping or unused poster area,
- overlap boundaries when enabled.

#### Sheet view

Shows one A4 page with:

- paper edge,
- blank cutting margin,
- image tile,
- exact cutting guides,
- overlap treatment,
- optional page label.

The user can select a sheet from Poster view and move between adjacent sheets. Zooming and panning do not modify output.

The preview uses the same canonical Rust geometry as PDF generation.

### Step 7 — Review generation summary

Before export, the app keeps the following visible:

- A4 orientation,
- columns × rows,
- total page count,
- assembled width × height,
- output DPI,
- effective source DPI,
- image-quality warning when applicable.

Warnings do not block export unless a hard validation limit is exceeded.

The user may enable **Compression** to cap raster output at 150 DPI and use JPEG quality 60 for a substantially smaller, lossy PDF.

The app reminds the user:

> Print the generated PDF at Actual size / 100%.

### Step 8 — Start PDF generation

The user clicks **Export PDF**.

The app performs final validation before opening the save dialog. If valid, the user selects a filename and destination using the native macOS save dialog.

If a file already exists, replacement follows normal macOS confirmation behavior.

### Step 9 — Generate the rasterbation

Rust generates the PDF sequentially, one A4 page at a time.

For every page, the app:

1. Maps the page to the common poster coordinate system.
2. Renders the correct original-image tile at the selected DPI.
3. Keeps the cutting margin blank.
4. Adds vector cutting guides at the exact inner margin boundary.
5. Adds optional overlap and labels.
6. Writes the page to a temporary PDF.
7. Reports progress to the interface.

The user sees:

- current phase,
- completed pages,
- total pages,
- percentage progress,
- **Cancel export**.

The app remains responsive throughout generation.

#### Cancellation branch

If the user cancels:

1. Stop between safe page or processing operations.
2. Delete temporary output.
3. Leave no incomplete final PDF.
4. Return to the configured preview with all settings preserved.

#### Failure branch

If generation fails:

1. Delete temporary output.
2. Preserve image and settings.
3. Explain the issue in actionable language.
4. Offer **Try again** or allow a different destination.

Typical failures include insufficient disk space, unwritable destination, encoding failure, or resource limits.

### Step 10 — Complete export

After all pages are written successfully, the app atomically moves the temporary PDF to the chosen destination.

The completion state shows:

- **PDF generated successfully**,
- output filename and location,
- page count,
- **Reveal in Finder**,
- **Export again**.

The current project remains open so the user can adjust settings and generate another version.

### Step 11 — Print and assemble

The final in-app instruction is:

1. Open the PDF in a compatible viewer.
2. Print at **Actual size / 100%**.
3. Disable automatic fit-to-page scaling.
4. Cut each sheet along its inner guides.
5. Arrange sheets left-to-right and top-to-bottom using page labels when enabled.
6. Join the retained image tiles, accounting for overlap if configured.

## 3. Returning-User Flow

The app remembers the latest non-image settings locally, including:

- sizing mode,
- A4 orientation,
- cutting-margin preferences,
- guide preferences,
- overlap,
- labels,
- output DPI.

On the next launch:

1. Show the empty import state.
2. Do not reopen or retain the previous private image automatically.
3. Apply remembered settings after a new image is selected.
4. Validate those settings against the new image and current page limits.

## 4. Keyboard Flow

Essential actions must be available without a pointer:

- `⌘O`: choose image,
- `⌘E`: export PDF when valid,
- `⌘+` / `⌘−`: zoom preview,
- `⌘0`: fit preview,
- `Escape`: close a drawer/popover or cancel an active drag state,
- `Tab` / `Shift+Tab`: move through controls in visual order.

Export progress, errors, warnings, cancellation, and completion are announced through accessible live regions.

## 5. Flow Acceptance Criteria

The flow is successful when:

- a first-time user can go from image selection to PDF without documentation,
- the image and preview remain visually dominant,
- every output-affecting setting produces clear visual feedback,
- the user can inspect both the complete poster and an individual sheet,
- invalid settings explain how to recover,
- projects above 100 pages warn and projects above 400 pages cannot export,
- generation shows accurate progress and can be safely cancelled,
- failed or cancelled generation leaves no partial final PDF,
- the completed PDF can be revealed in Finder,
- the user is clearly instructed to print at Actual size / 100%,
- no visual effects or non-A4 formats appear in the version 1 flow.
