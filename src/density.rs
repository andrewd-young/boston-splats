// A periodic patch of fine Gaussian samples. Reuse it at several spacings
// instead of retaining millions of secondary vertices per neighbourhood.
pub(super) fn bake() -> Vec<u8> {
    const N: usize = 512;
    let mut field = vec![0u8; N * N];
    let mut seed = 751u32;
    let mut rand = || crate::random(&mut seed);
    for _ in 0..22_000 {
        let x = rand() * N as f32;
        let y = rand() * N as f32;
        let intensity = 120. + 135. * rand();
        // Wrap all seven texels across the tile boundary. Sample at pixel centres.
        for j in y as usize..y as usize + 7 {
            for i in x as usize..x as usize + 7 {
                let r2 = (i as f32 - x - 2.5).powi(2) + (j as f32 - y - 2.5).powi(2);
                let pixel = &mut field[(j % N) * N + i % N];
                *pixel = pixel.saturating_add((intensity * (-0.64 * r2).exp()) as u8);
            }
        }
    }
    field
}
