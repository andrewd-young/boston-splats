mod gpu;
mod view;

use boston_unbuilt::trial::scene;
use std::error::Error;
use std::path::PathBuf;
use std::time::Instant;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

struct Options {
    width: u32,
    height: u32,
    preset: usize,
    frames: usize,
    hours: f32,
    speed: f32,
    output: PathBuf,
}

impl Options {
    fn parse() -> Result<Option<Self>> {
        let mut options = Self {
            width: 1280,
            height: 720,
            preset: 3,
            frames: 120,
            hours: 8.75,
            speed: 0.0,
            output: "trial.png".into(),
        };
        let mut args = std::env::args().skip(1);
        while let Some(key) = args.next() {
            if key == "--help" || key == "-h" {
                println!("Usage: boston-unbuilt-trial [--width 1280] [--height 720] [--preset 1|2|3] [--frames 120] [--hour 8.75] [--speed 0] [--output trial.png]");
                println!("Hour is local decimal time. Speed is metres per second along the preset heading.");
                return Ok(None);
            }
            let value = args
                .next()
                .ok_or_else(|| format!("missing value for {key}"))?;
            match key.as_str() {
                "--width" => options.width = value.parse()?,
                "--height" => options.height = value.parse()?,
                "--preset" => options.preset = value.parse()?,
                "--frames" => options.frames = value.parse()?,
                "--hour" => options.hours = value.parse()?,
                "--speed" => options.speed = value.parse()?,
                "--output" => options.output = value.into(),
                _ => return Err(format!("unknown option {key}").into()),
            }
        }
        if options.width == 0 || options.height == 0 || options.frames == 0 {
            return Err("width, height and frames must be positive".into());
        }
        if !(1..=3).contains(&options.preset) {
            return Err("preset must be 1, 2 or 3".into());
        }
        if !(0.0..24.0).contains(&options.hours) || !options.speed.is_finite() {
            return Err("hour must be in [0, 24) and speed must be finite".into());
        }
        Ok(Some(options))
    }
}

fn main() -> Result<()> {
    let Some(options) = Options::parse()? else {
        return Ok(());
    };
    let view = view::preset(options.preset);
    let start = Instant::now();
    let mut scene = scene(view.x, view.z);
    println!(
        "Scene generated in {:.1} ms, {} triangles, {} splats",
        start.elapsed().as_secs_f64() * 1000.0,
        scene.triangles.len() / 3,
        scene.points.len()
    );
    let initial = view::uniforms(
        &view,
        scene.eye_y,
        0.0,
        0.0,
        options.width as f32 / options.height as f32,
        options.height as f32,
        options.hours,
    );
    view::retain_splats(
        &mut scene.points,
        &initial,
        options.speed.abs() * options.frames as f32 / 60.0,
    );
    println!(
        "{} splats retained for this camera path",
        scene.points.len()
    );
    let gpu = pollster::block_on(gpu::Renderer::new(
        options.width,
        options.height,
        &scene.triangles,
        &scene.points,
    ))?;
    let frame = |elapsed| {
        gpu.frame(&view::uniforms(
            &view,
            scene.eye_y,
            elapsed,
            options.speed * elapsed,
            options.width as f32 / options.height as f32,
            options.height as f32,
            options.hours,
        ))
    };
    for _ in 0..8 {
        frame(0.0);
    }
    let mut intervals = Vec::with_capacity(options.frames);
    for index in 0..options.frames {
        let start = Instant::now();
        frame(index as f32 / 60.0);
        intervals.push(start.elapsed().as_secs_f64() * 1000.0);
    }
    intervals.sort_by(f64::total_cmp);
    let median = (intervals[(intervals.len() - 1) / 2] + intervals[intervals.len() / 2]) / 2.0;
    let p95 = intervals[(intervals.len() * 95).div_ceil(100) - 1];
    println!(
        "{} × {}, 4× MSAA, {} GPU-completed frames, median {:.2} ms, p95 {:.2} ms",
        options.width, options.height, options.frames, median, p95
    );
    gpu.save(&options.output)?;
    println!("Saved {}", options.output.display());
    Ok(())
}
