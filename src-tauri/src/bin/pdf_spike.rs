use std::path::PathBuf;

use anyhow::Result;
use clap::Parser;

#[derive(Debug, Parser)]
#[command(about = "Generate Milestone 0 dimensional PDF fixtures")]
struct Args {
    #[arg(long, default_value = "benchmarks/results")]
    output_dir: PathBuf,
    #[arg(long, default_value_t = 150)]
    dpi: u16,
}

fn main() -> Result<()> {
    let args = Args::parse();
    rasterbator_lib::spike_pdf::run_spike(&args.output_dir, args.dpi)
}
