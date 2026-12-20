use std::process::Command;

fn main() {
    for input in ["scripts/pack-lamps.py", "assets/back-bay-lamps.glb"] {
        println!("cargo:rerun-if-changed={input}");
    }
    let status = Command::new("python3")
        .args(["scripts/pack-lamps.py", "assets/back-bay-lamps.glb"])
        .arg(std::env::var_os("OUT_DIR").unwrap())
        .status()
        .expect("Python is required to pack GLB assets");
    assert!(status.success(), "Could not pack the lamp kit");
}
