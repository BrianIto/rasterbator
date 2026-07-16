# Rasterbator Test Strategy

This document defines the automated-testing approach for Rasterbator. It turns the acceptance criteria in [PLAN.md](./PLAN.md), [DESIGN.md](./DESIGN.md), and [USER_FLOW.md](./USER_FLOW.md) into repeatable checks.

[AGENTS.md](./AGENTS.md) is the source of truth for agent and contributor instructions. If this document conflicts with `AGENTS.md`, follow `AGENTS.md` and update this document. Product scope remains governed by the precedence rules in `AGENTS.md`.

## 1. Goals

Automated tests must provide confidence that:

- Rust remains the canonical source of geometry and validation.
- Preview and PDF export consume the same layout result.
- A4 pages, margins, guides, labels, overlap, and tile order are dimensionally correct.
- Adjacent pages represent one continuous poster coordinate system without seams.
- untrusted images, paths, and settings fail safely and predictably.
- progress, cancellation, stale-preview handling, and atomic output behavior work.
- the keyboard and screen-reader flow remains usable.
- test output is deterministic and suitable for CI.

Automation complements, but cannot replace, the physical print-and-assemble release gate.

## 2. Testing Principles

1. **Test geometry before UI.** Add or update Rust tests before exposing geometry through Tauri or rendering it in React.
2. **Test behavior at the lowest useful layer.** Prefer fast unit tests; add integration tests where serialization, files, PDF structure, or async job behavior matters.
3. **Do not duplicate formulas in tests or TypeScript.** Assert known examples, invariants, and canonical Rust results rather than implementing a second geometry engine as an oracle.
4. **Use deterministic inputs.** Fix DPI, timestamps, random seeds, fonts, color profiles, and metadata where they influence output.
5. **Do not compare PDF bytes.** PDF object order, compression, and metadata can change without changing output. Inspect structure and geometry, then rasterize selected pages for visual comparison.
6. **Test public behavior.** Frontend tests interact through labels, roles, visible messages, and typed command adapters rather than component internals.
7. **Every bug gets a regression test** at the narrowest layer that reproduces it.
8. **No personal images in fixtures.** Use small generated or intentionally licensed fixtures only.

## 3. Proposed Test Stack

Finalize versions during Milestone 0 and commit all lockfiles.

### Rust

- Built-in Rust test framework for unit and integration tests.
- `proptest` for geometry, conversion, validation, and page-mapping invariants.
- `tempfile` for export, cancellation, and cleanup tests.
- An image comparison helper built on the selected Rust image stack.
- A PDF parser appropriate to the selected writer for page boxes, content streams, and metadata inspection.
- `cargo-fuzz` or an equivalent fuzz target for decoders and command-boundary validation; run on a schedule rather than every local check.
- Criterion-style benchmarks only for performance tracking; benchmark thresholds must not be ordinary unit tests.

### Frontend

- Vitest with jsdom.
- React Testing Library and `@testing-library/user-event`.
- `vitest-axe` or Axe for focused automated accessibility checks.
- A typed frontend adapter around Tauri `invoke`, events, dialogs, and file-manager actions so tests can use deterministic fakes.

### End-to-end

Use two complementary seams:

1. Frontend workflow tests run in a browser-like environment with a fake typed Tauri adapter.
2. Rust command/integration tests exercise the real geometry, renderer, PDF writer, filesystem behavior, and event model.

A packaged-app automation spike may evaluate macOS UI automation after scaffolding. Do not make a fragile macOS WebView driver the sole release gate. Until reliable packaged-app automation exists, keep one short manual packaged-app smoke check in the release checklist.

## 4. Test Layers

### A. Rust unit tests

Place tests beside small modules where practical.

Cover:

- millimeter-to-point and millimeter-to-pixel conversion;
- the documented pixel-rounding policy, including half-pixel and odd-dimension cases;
- A4 portrait and landscape dimensions;
- tile size, step size, grid dimensions, and assembled dimensions;
- zero and non-zero overlap;
- contain and cover fitting without changing the oriented source aspect ratio;
- all applicable horizontal and vertical alignments;
- poster-to-page and page-to-source coordinate mapping;
- left-to-right, top-to-bottom ordering and labels;
- EXIF orientation before layout calculation;
- effective source DPI and quality-state boundaries;
- warning above 100 pages and rejection above 400 pages;
- invalid margin, overlap, guide, label, numeric, and resource-limit values;
- stable error codes.

Use table-driven tests for known boundary examples and property tests for invariants such as:

- conversions are monotonic and round-trip within documented tolerance;
- finite valid inputs never produce NaN, infinity, or negative dimensions;
- every tile lies inside its physical page;
- overlap is smaller than the tile on each relevant axis;
- neighboring pages map their shared or repeated region to the same poster coordinates;
- all source crops stay within the oriented source bounds;
- page count equals `rows × columns` and never exceeds the accepted limit;
- changing output DPI changes raster dimensions, not physical geometry;
- every accepted sizing and fit mode preserves the oriented source aspect ratio within floating-point tolerance.

### B. Rust integration tests

Exercise module boundaries and real temporary files.

Cover:

- PNG, JPEG, and WebP decode;
- EXIF rotations and mirrored orientations;
- transparency and color conversion;
- corrupt, truncated, unsupported, oversized, and decompression-bomb-like inputs;
- command request/response serialization and stable errors;
- preview request IDs and stale-result rejection support;
- progress events containing job ID, phase, completed pages, and total pages;
- cancellation at multiple safe points;
- destination-not-writable and simulated write/encode failures;
- temporary-file deletion after success, cancellation, and failure;
- atomic replacement without exposing a partial final PDF;
- memory-conscious sequential rendering behavior.

Inject clocks, job IDs, filesystem operations, and failure points where needed. Tests must not depend on timing races or arbitrary sleeps.

### C. Renderer golden-image tests

Use tiny deterministic fixtures that make mapping errors obvious:

- numbered/color-coded page grid;
- one-pixel and multi-pixel checkerboards;
- horizontal and vertical gradients;
- odd source dimensions;
- transparent PNG;
- extreme portrait and landscape images;
- high-contrast features crossing horizontal and vertical seams;
- contain letterboxing and cover cropping at every alignment.

Compare decoded pixel buffers in a fixed color space. Record both:

- a strict maximum per-channel difference; and
- a small permitted changed-pixel ratio when library resampling makes exact equality inappropriate.

Start with zero tolerance where possible. Any non-zero tolerance must be documented next to the golden and must still detect one-pixel shifts or seam errors. Golden updates require visual review and an explanation in the change.

### D. PDF integration tests

Generate PDFs in temporary directories and inspect semantics rather than raw bytes.

Assert:

- the expected page count and left-to-right, top-to-bottom order;
- exact A4 media boxes in the selected orientation within a documented point tolerance;
- one correct image tile on every page;
- blank cutting margins at the configured physical dimensions;
- vector full-border guides and corner marks at the canonical coordinates;
- guide enabled/disabled behavior, width, and color;
- compression disabled/enabled behavior, including the 150 DPI cap, JPEG quality profile, parseable output, and preserved vector guides;
- labels remain entirely in discarded margins and do not cross guides;
- overlap maps to identical poster content on adjacent pages;
- metadata fields exist while nondeterministic creation dates are ignored or injected;
- the file parses successfully and selected pages rasterize successfully;
- cancellation and failures leave no final partial file.

Rasterize a representative subset of pages—corners, an interior page, and seam neighbors—and compare them with approved images. Keep a small 2 × 2 fixture as the primary integration case.

Do not rely only on viewer screenshots: structural assertions are required for physical coordinates and vector guides.

### E. Frontend unit and component tests

Mock only the typed desktop adapter, not geometry formulas.

Cover:

- empty, drag-over, decoding, configured, exporting, success, cancellation, and failure states;
- preserving the current project after an invalid replacement image;
- remembered non-image preferences without retaining the previous image;
- settings controls sending typed requests and displaying canonical layout responses, including accepted and malformed decimal page-width values and canonically derived rows;
- warning above 100 pages and blocking behavior above 400;
- inline recovery guidance for invalid margins, overlap, labels, and destinations;
- poster/sheet switching, page selection, and adjacent-page navigation;
- fitting the complete poster within the preview viewport without canvas scrolling, and retaining zoom and pan when appropriate;
- debounced previews and rejection of out-of-order stale responses;
- progress for the matching job only;
- cancellation preserving image, settings, and preview;
- successful export and Reveal in Finder;
- all user-facing copy coming from translation keys;
- no MVP controls for effects, other paper sizes, accounts, or cloud features.

Prefer role/name queries and user events. Snapshot tests may cover small stable structures but must not replace behavior assertions.

### F. Accessibility and keyboard tests

Automate checks for:

- logical tab order and no keyboard traps;
- `⌘O`, `⌘E`, `⌘+`, `⌘−`, `⌘0`, and `Escape` behavior;
- labels and descriptions for fields;
- accessible names for icon-only controls;
- segmented-control selection semantics;
- focus movement to the related invalid field when a warning is activated;
- live-region announcements for load, validation, progress milestones, cancellation, failure, and completion;
- non-color warning and preview indicators;
- reduced-motion behavior;
- reduced-transparency/increased-contrast fallback classes;
- usable layout at `1024 × 700` and the settings drawer breakpoint.

Axe catches only a subset of accessibility defects. Keyboard operation, contrast, macOS screen-reader announcements, and visual focus still require release checks.

### G. Security, robustness, and fuzz tests

Test the Rust boundary with malformed serialized settings, non-finite numbers, extreme dimensions, invalid colors, unsafe paths, broken images, duplicate job IDs, and cancellation races.

Fuzz targets should include:

- image metadata probing before full decode;
- settings deserialization and validation;
- geometry calculation from accepted settings;
- page/source crop calculation;
- PDF content inputs that are under application control.

A fuzz failure must save a minimal regression fixture without committing private source data.

### H. Performance tests

Benchmark release builds on a documented Mac using generated fixtures:

- preview latency for common and large images;
- sequential 3 × 3 export at 150 and 300 DPI;
- peak resident memory for the 300 DPI case;
- cancellation latency;
- progress frequency;
- temporary disk usage.

Record machine model, macOS version, commit, fixture, and command. Track the PLAN targets, including preview completion and roughly 500 MB peak memory, but use trend-based alerts in CI to avoid noisy failures on shared runners. Run full performance checks before release and after renderer/PDF changes.

## 5. Fixtures and Test Data

Use a structure similar to:

```text
tests/
├── fixtures/
│   ├── images/          # Small generated/approved source images
│   ├── malformed/       # Minimal invalid files
│   └── exif/            # Orientation cases
├── golden/
│   ├── render/          # Approved decoded page images
│   └── pdf-raster/      # Approved rasterized PDF pages
└── expected/            # Human-readable geometry expectations
```

Each fixture should have a short README or manifest stating its purpose, dimensions, generation method, license/source, and expected behavior. Generate large stress fixtures during the test run; do not commit large binaries. Generated PDFs and temporary renders are CI artifacts, not repository files.

## 6. Required Test Cases by Milestone

### Milestone 0

- Decoder/EXIF matrix for PNG, JPEG, and WebP.
- One-page and 2 × 2 PDF structural checks.
- Known-margin vector-guide coordinate test.
- 150/300 DPI benchmark baseline.
- PDF compatibility and physical measurement recorded manually.

### Milestone 1

- Geometry unit tables and property tests.
- Validation and page-limit boundaries.
- Seam-continuity and page-order tests.
- Stable serialization fixtures for canonical Rust layout results.

### Milestone 2

- Import state and replacement-failure tests.
- Settings and persistence tests.
- Translation-key and validation-message tests.
- Keyboard tests for available actions.

### Milestone 3

- Canonical-layout preview contract tests.
- Poster/sheet interaction tests.
- Stale-preview, debounce, cache-key, zoom, and pan tests.
- Representative preview goldens and accessibility checks.

### Milestone 4

- Complete PDF structural and rasterized integration suite.
- Progress, cancellation, failure injection, cleanup, and atomic rename tests.
- Overlap, labels, all guide styles, DPI options, and orientation tests.
- Physical 2 × 2 release fixture.

### Milestone 5

- Resource-limit and fuzz regression suite.
- Minimum-window, reduced-motion/transparency, keyboard, and screen-reader checks.
- Reproducible packaged-app smoke check.
- CI and release-checklist enforcement.

## 7. Local and CI Gates

Establish package scripts during scaffolding so contributors do not need to remember tool-specific commands. The intended gates are:

### Fast pre-commit

- formatting;
- linting;
- TypeScript type checking;
- Rust unit tests;
- frontend unit/component tests affected by the change.

### Pull request / normal CI

- `cargo fmt --check`;
- `cargo clippy --all-targets --all-features -- -D warnings`;
- `cargo test --all-targets --all-features`;
- frontend format check, lint, strict type check, and full Vitest run;
- renderer golden tests;
- PDF integration tests;
- production frontend build;
- macOS Tauri build once scaffolding exists.

### Scheduled or pre-release

- fuzzing for a fixed time budget;
- large-fixture robustness tests;
- performance and memory benchmarks;
- packaged-app smoke check;
- viewer compatibility checks;
- physical print, measure, cut, and assembly checks.

CI must retain useful failure artifacts—actual image, expected image, diff, parsed geometry, logs, and failed PDFs—while ensuring they contain only repository fixtures. Tests must be deterministic, parallel-safe, and isolated in temporary directories.

## 8. Coverage and Review Policy

Coverage percentages are diagnostic, not the definition of quality. Prioritize complete branch and boundary coverage for:

- geometry and validation;
- page/source mapping;
- cleanup and atomic file replacement;
- cancellation and stale-job handling;
- command authorization and resource limits.

A change is not complete when it adds or changes output behavior without updating the relevant automated test. Reviews of golden changes, PDF tolerances, or skipped tests must explain why behavior changed. Quarantined tests need an owner/reason and must not silently become permanent.

## 9. Manual Release Gates

The following remain mandatory because ordinary automated tests cannot prove printer behavior or physical assembly:

1. Open the generated fixture in macOS Preview, Chrome, and Adobe Acrobat Reader.
2. Print the calibration fixture at **Actual size / 100%** with fit-to-page disabled.
3. Measure A4 dimensions, retained tile dimensions, margin, and guide positions.
4. Print, cut, and assemble the approved 2 × 2 fixture.
5. Confirm tile order, seam continuity, overlap behavior, labels, and guide usability.
6. Record printer, driver, viewer/version, scaling settings, paper, ruler accuracy, date, commit, and measured results.

A failed physical gate blocks release even when all automated tests pass.

## 10. Definition of a Tested Change

Before marking work complete:

- tests were added or updated at the appropriate layer;
- all relevant local quality commands pass;
- canonical geometry was not copied into TypeScript or test helpers;
- fixtures and goldens are intentional, documented, and reviewed;
- cleanup and error paths were tested for file-producing changes;
- accessibility behavior was checked for UI changes;
- benchmark or physical checks were rerun when the change can affect performance or dimensions;
- the result and any checks that could not be run are reported clearly.
