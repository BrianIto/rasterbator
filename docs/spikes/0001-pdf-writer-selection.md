# Milestone 0 PDF crate spike

**Status:** selected `pdf-writer` 0.12.1 for the MVP  
**Date:** 2026-07-16

## Scope

The spike generated one-page, 2 × 2, and benchmark 3 × 3 portrait A4 PDFs with:

- a deterministic RGB test pattern rendered one tile at a time;
- a blank 10 mm margin;
- a 0.25 pt vector cutting rectangle at the inner margin boundary;
- exact millimeter-to-point conversion at the PDF boundary;
- structural tests using `lopdf`.

Run it with:

```sh
npm run spike:pdf -- --output-dir benchmarks/results --dpi 150
npm run spike:pdf -- --output-dir benchmarks/results --dpi 300
```

Generated PDFs and raw benchmark logs are ignored by Git.

## Comparison

### `printpdf` 0.8.2

Advantages:

- higher-level document and image API;
- convenient image resource handling;
- broad built-in functionality that could accelerate prototypes.

Observed issue:

- the spike's A4 `MediaBox` was serialized as `595 × 842 pt`, despite supplying `210 × 297 mm` (the exact values are approximately `595.2756 × 841.8898 pt`). That is close enough for many documents but does not preserve the application's canonical physical conversion.
- its document model cloned and retained raw image resources until serialization, making strict one-page-at-a-time memory control less direct.

### `pdf-writer` 0.12.1

Advantages:

- writes exact floating-point media boxes and guide coordinates;
- exposes image XObjects, content streams, resources, and vector operations directly;
- allows each raw tile buffer to be compressed and dropped before rendering the next tile;
- produces a small API surface suitable for structural PDF tests.

Trade-off:

- the application must explicitly manage object references, image compression, color spaces, transforms, metadata, and later atomic output behavior.

## Decision

Use `pdf-writer`. Dimensional fidelity and explicit memory behavior outweigh the extra low-level code. Keep PDF object creation isolated behind the Rust PDF module so this decision can be revisited without affecting canonical geometry or React.

## Baseline results

Release build on an Apple M4, arm64, macOS 27.0 pre-release (`26A5378n`). The deterministic test pattern compresses unusually well, so these figures establish a code-path baseline rather than a real-photo throughput prediction.

| Grid  | DPI | Tile-render time | Complete PDF time |
| ----- | --: | ---------------: | ----------------: |
| 1 × 1 | 150 |           3.1 ms |           24.8 ms |
| 2 × 2 | 150 |           8.4 ms |           42.3 ms |
| 3 × 3 | 150 |          13.9 ms |           67.1 ms |
| 1 × 1 | 300 |           6.9 ms |           35.8 ms |
| 2 × 2 | 300 |          24.6 ms |          118.5 ms |
| 3 × 3 | 300 |          55.1 ms |          272.4 ms |

Peak resident memory for each command (which generated all three files in sequence) was approximately 18.2 MB at 150 DPI and 45.1 MB at 300 DPI. Baselines should be refreshed after renderer work begins.

## Interactive exporter performance update

After the initial UI export showed severe debug-build lag, the exporter was moved to a blocking worker, dev builds gained optimized Rust code, full white page rasters were replaced with image-region-only XObjects, Lanczos resizing was replaced with Catmull–Rom, and rendered tiles switched to JPEG quality 92 before PDF embedding.

A generated `2896 × 8688` RGB fixture matching the reported tall-image shape produced an 18-page landscape PDF at 150 DPI in **1.57 seconds** with a **4.1 MB** output on the Apple M4 baseline machine. Run the ignored benchmark with:

```sh
cargo test --manifest-path src-tauri/Cargo.toml benchmarks_tall_eighteen_page_export -- --ignored --nocapture
```

This benchmark measures the core page renderer/PDF builder and excludes source fixture construction and destination persistence. It is a development baseline, not a CI threshold.

## Outstanding physical checks

Before Milestone 0 can exit:

- open outputs in Preview, Chrome, and Acrobat Reader;
- print at Actual size / 100%;
- measure paper, 10 mm margins, 190 × 277 mm retained tiles, and guide positions;
- print, trim, and assemble the 2 × 2 fixture;
- record viewer, printer, driver, paper, ruler accuracy, date, and commit.
