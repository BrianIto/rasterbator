# Performance baselines

Milestone 0 benchmark methodology and current results are recorded in [`docs/spikes/0001-pdf-writer-selection.md`](../docs/spikes/0001-pdf-writer-selection.md).

Run release-mode technical fixtures at both supported baseline DPIs:

```sh
cargo run --release --manifest-path src-tauri/Cargo.toml --bin pdf-spike -- --output-dir benchmarks/results --dpi 150
cargo run --release --manifest-path src-tauri/Cargo.toml --bin pdf-spike -- --output-dir benchmarks/results --dpi 300
```

`benchmarks/results/` is ignored because PDFs and machine-specific raw logs are build artifacts.
