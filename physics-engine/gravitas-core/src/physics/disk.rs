//! Novikov-Thorne thin accretion disk model (Page & Thorne 1974).
//!
//! Implements the FULL relativistic flux formula for a geometrically thin,
//! optically thick accretion disk in Kerr spacetime. This replaces the
//! simplified T ~ r^{-3/4} approximation with the exact GR result.
//!
//! # References
//!
//! - Novikov, I. D. & Thorne, K. S. (1973). "Astrophysics of Black Holes"
//! - Page, D. N. & Thorne, K. S. (1974). "Disk-Accretion onto a Black Hole"
//! - Bardeen, Press & Teukolsky (1972). "ISCO and Circular Orbits"

use crate::metric::{Kerr, Metric, Orbit};

// ============================================================================
// Circular orbit quantities in Kerr spacetime (equatorial, Boyer-Lindquist)
// ============================================================================

/// Specific energy E of a prograde circular equatorial orbit at r,
/// Bardeen 1973 dimensionless form with v = √(M/r) and a* = a/M:
///
///   E/μ = (1 − 2 v² + a* v³) / √(1 − 3 v² + 2 a* v³).
///
/// Returns 1.0 inside the photon sphere where no circular orbit
/// exists.
fn specific_energy(r: f64, m: f64, a: f64) -> f64 {
    let rm = r / m;
    let v = (m / r).sqrt();
    let v3 = v * v * v;
    let a_star = a / m;

    let num = 1.0 - 2.0 / rm + a_star * v3;
    let den_sq = 1.0 - 3.0 / rm + 2.0 * a_star * v3;

    if den_sq <= 0.0 {
        return 1.0;
    }
    num / den_sq.sqrt()
}

/// Specific axial angular momentum L_z of a prograde circular
/// equatorial orbit at r, Bardeen 1973 form:
///
///   L_z/(μM) = (1 − 2 a* v³ + a*² v⁴) / [v · √(1 − 3 v² + 2 a* v³)].
///
/// Returns 0.0 inside the photon sphere.
fn specific_angular_momentum(r: f64, m: f64, a: f64) -> f64 {
    let rm = r / m;
    let v = (m / r).sqrt();
    let v3 = v * v * v;
    let v4 = v3 * v;
    let a_star = a / m;
    let a_star_sq = a_star * a_star;

    let num = m * (1.0 - 2.0 * a_star * v3 + a_star_sq * v4);
    let den_sq = 1.0 - 3.0 / rm + 2.0 * a_star * v3;

    if den_sq <= 0.0 {
        return 0.0;
    }
    num / (v * den_sq.sqrt())
}

/// Angular velocity Omega of a circular equatorial orbit.
///
/// Omega = sqrt(M) / (r^{3/2} + a*sqrt(M))
fn angular_velocity(r: f64, m: f64, a: f64) -> f64 {
    m.sqrt() / (r.powf(1.5) + a * m.sqrt())
}

// ============================================================================
// Full Page-Thorne (Novikov-Thorne) relativistic flux
// ============================================================================

/// The gas has positive angular momentum. Negative a* means a counter-rotating hole.
pub fn disk_isco(bh: &Kerr) -> f64 {
    bh.isco(if bh.spin() < 0.0 {
        Orbit::Retrograde
    } else {
        Orbit::Prograde
    })
}

/// Compute the Page-Thorne radiative flux F(r) for a Novikov-Thorne disk.
///
/// The flux per unit proper area of the disk is:
///
///   F(r) = -(M_dot / (4 pi r)) * (Omega,r / (E - Omega*Lz)^2)
///          * integral_{r_isco}^{r} (E - Omega*Lz) * Lz,r  dr'
///
/// where E, Lz, Omega are the specific energy, angular momentum, and angular
/// velocity of circular equatorial geodesics. The subscript ,r denotes d/dr.
///
/// This function evaluates the integral numerically using Simpson's rule.
///
/// # Arguments
/// - `r` -- Radius at which to evaluate the flux (must be > r_isco)
/// - `bh` -- Kerr black hole
/// - `m_dot` -- Mass accretion rate (sets overall scale)
///
/// # Returns
/// The dimensionless flux F(r) * 4pi / M_dot. Multiply by M_dot/(4 pi) to get
/// physical flux.
pub fn page_thorne_flux(r: f64, bh: &Kerr, m_dot: f64) -> f64 {
    let inner = disk_isco(bh);
    if r <= inner || m_dot <= 0.0 {
        return 0.0;
    }
    m_dot * flux_from_integral(r, bh, flux_integral(inner, r, bh, 200))
}

fn flux_integral(r_isco: f64, r: f64, bh: &Kerr, n: usize) -> f64 {
    let m = bh.mass();
    let a = bh.a();
    // Numerical integration of the Page-Thorne integrand from r_isco to r
    // using composite Simpson's rule

    let h = (r - r_isco) / n as f64;

    if h <= 0.0 {
        return 0.0;
    }

    let integrand = |rp: f64| -> f64 {
        let ep = specific_energy(rp, m, a);
        let lzp = specific_angular_momentum(rp, m, a);
        let omp = angular_velocity(rp, m, a);

        // dLz/dr at r'
        let drp = rp * 1e-5;
        let dlz_dr = (specific_angular_momentum(rp + drp, m, a)
            - specific_angular_momentum(rp - drp, m, a))
            / (2.0 * drp);

        (ep - omp * lzp) * dlz_dr
    };

    // Simpson's 1/3 rule
    let mut sum = integrand(r_isco) + integrand(r);
    for i in 1..n {
        let rp = r_isco + i as f64 * h;
        let weight = if i % 2 == 0 { 2.0 } else { 4.0 };
        sum += weight * integrand(rp);
    }
    sum * h / 3.0
}

fn flux_from_integral(r: f64, bh: &Kerr, integral: f64) -> f64 {
    let m = bh.mass();
    let a = bh.a();
    // Quantities at radius r
    let e_r = specific_energy(r, m, a);
    let lz_r = specific_angular_momentum(r, m, a);
    let omega_r = angular_velocity(r, m, a);

    let denom = e_r - omega_r * lz_r;
    if denom.abs() < 1e-30 {
        return 0.0;
    }

    // Numerical derivative: dOmega/dr at r
    let dr = r * 1e-5;
    let omega_dr = (angular_velocity(r + dr, m, a) - angular_velocity(r - dr, m, a)) / (2.0 * dr);

    // F(r) = -(M_dot / (4pi r)) * (dOmega/dr) / (E - Omega*Lz)^2 * integral
    // We return F * 4pi / M_dot (dimensionless), then scale by m_dot
    // The equatorial (t, r, phi) determinant contributes sqrt(-g) = r.
    // This recovers F ~ 3 M dot{M} / (8 pi r^3) in the weak field.
    let flux = -omega_dr * integral / (r * denom * denom);

    // flux should be positive for physical emission
    flux.max(0.0)
}

/// Temperature profile from the full Page-Thorne flux.
///
/// T(r) = [F(r) / sigma_SB]^{1/4}
///
/// We use an effective sigma_SB = 1 in geometric units and scale the result
/// to produce temperatures in the range ~10^6 - 10^8 K typical of stellar-mass
/// black hole accretion disks.
pub fn temperature(r: f64, bh: &Kerr, m_dot: f64) -> f64 {
    let flux = page_thorne_flux(r, bh, m_dot);
    if flux <= 0.0 {
        return 0.0;
    }

    // Scale to physical temperature
    // T_max ~ 10^7 K for M_dot ~ 1 (Eddington), M ~ 10 M_sun
    let t_scale = 1e7;
    // The flux already contains the accretion rate.
    t_scale * flux.powf(0.25)
}

/// Sample the zero-torque disk from the ISCO through 100 M on a logarithmic
/// grid. Integrate only each new interval. Equal log steps resolve the peak
/// near the inner edge even for rapidly spinning holes.
pub fn generate_temperature_lut(bh: &Kerr, width: usize) -> Vec<f32> {
    let inner = disk_isco(bh);
    let span = (100.0 * bh.mass() / inner).ln();
    let mut profile = vec![0.0_f32; width];
    let mut peak = 0.0_f32;
    let mut integral = 0.0;
    let mut prev = inner;
    for (i, value) in profile.iter_mut().enumerate().skip(1) {
        let r = inner * (span * i as f64 / (width - 1) as f64).exp();
        integral += flux_integral(prev, r, bh, 2);
        *value = flux_from_integral(r, bh, integral).sqrt().sqrt() as f32;
        peak = peak.max(*value);
        prev = r;
    }
    if peak > 0.0 {
        for t in &mut profile {
            *t /= peak;
        }
    }
    profile
}

/// Compute the flux-weighted effective temperature at multiple radii.
///
/// Returns `(radii, temperatures)` as parallel vectors, useful for plotting.
pub fn temperature_profile(bh: &Kerr, n_points: usize) -> (Vec<f64>, Vec<f64>) {
    let rin = disk_isco(bh);
    let rout = 50.0 * bh.mass();
    let mut radii = Vec::with_capacity(n_points);
    let mut temps = Vec::with_capacity(n_points);

    for i in 0..n_points {
        let t = i as f64 / (n_points - 1).max(1) as f64;
        let r = rin + t * (rout - rin);
        radii.push(r);
        temps.push(temperature(r, bh, 1.0));
    }

    (radii, temps)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn disk_profile_matches_independent_radial_integrals() {
        for spin in [-0.99, 0.0, 0.5, 0.99] {
            let bh = Kerr::new(2.0, spin);
            let rin = disk_isco(&bh);
            let table = generate_temperature_lut(&bh, 512);
            assert_eq!(table[0], 0.0);
            let peak = table.iter().position(|&v| v == 1.0).unwrap();
            let radius = |i: usize| rin * (200.0 / rin).powf(i as f64 / 511.0);
            let max_t = temperature(radius(peak), &bh, 1.0);
            for i in [5, 32, 128, 310, 511] {
                let expected = temperature(radius(i), &bh, 1.0) / max_t;
                assert!((table[i] as f64 - expected).abs() < 0.001);
            }
            assert!(
                (temperature(30.0, &bh, 16.0) / temperature(30.0, &bh, 1.0) - 2.0).abs() < 1e-8
            );
        }
    }

    #[test]
    fn signed_disk_and_weak_field_limit() {
        let bh = Kerr::new(1.0, -0.9);
        assert!((disk_isco(&bh) - 8.71735).abs() < 0.0001);
        assert_eq!(page_thorne_flux(8.0, &bh, 1.0), 0.0);
        let ratio = page_thorne_flux(500.0, &bh, 1.0) / page_thorne_flux(1000.0, &bh, 1.0);
        assert!((ratio - 8.0).abs() < 0.6);
    }

    #[test]
    fn test_flux_zero_at_isco() {
        let bh = Kerr::new(1.0, 0.0);
        let isco = disk_isco(&bh);
        let f = page_thorne_flux(isco, &bh, 1.0);
        assert!(
            f.abs() < 1e-10,
            "Flux at ISCO should be zero (no-torque BC), got {}",
            f
        );
    }

    #[test]
    fn test_flux_positive_outside_isco() {
        let bh = Kerr::new(1.0, 0.0);
        let isco = disk_isco(&bh);
        let f = page_thorne_flux(isco * 1.5, &bh, 1.0);
        assert!(f > 0.0, "Flux should be positive outside ISCO, got {}", f);
    }

    #[test]
    fn test_flux_decays_at_large_r() {
        let bh = Kerr::new(1.0, 0.0);
        let f_near = page_thorne_flux(10.0, &bh, 1.0);
        let f_far = page_thorne_flux(40.0, &bh, 1.0);
        assert!(
            f_near > f_far,
            "Flux should decay with radius: F(10M)={} > F(40M)={}",
            f_near,
            f_far
        );
    }

    #[test]
    fn test_spinning_bh_has_higher_peak_flux() {
        let bh_schwarz = Kerr::new(1.0, 0.0);
        let bh_kerr = Kerr::new(1.0, 0.9);

        // Find peak flux for each by scanning
        let mut max_schwarz = 0.0_f64;
        let mut max_kerr = 0.0_f64;

        for i in 1..100 {
            let r_s = bh_schwarz.isco(Orbit::Prograde) + i as f64 * 0.2;
            let r_k = bh_kerr.isco(Orbit::Prograde) + i as f64 * 0.2;
            max_schwarz = max_schwarz.max(page_thorne_flux(r_s, &bh_schwarz, 1.0));
            max_kerr = max_kerr.max(page_thorne_flux(r_k, &bh_kerr, 1.0));
        }

        assert!(
            max_kerr > max_schwarz,
            "Spinning BH should have higher peak flux: Kerr={:.6} vs Schwarz={:.6}",
            max_kerr,
            max_schwarz
        );
    }

    #[test]
    fn test_temperature_profile_peaks_near_isco() {
        let bh = Kerr::new(1.0, 0.0);
        let isco = disk_isco(&bh);
        let (radii, temps) = temperature_profile(&bh, 200);

        // Find peak
        let (peak_idx, peak_temp) = temps
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.partial_cmp(b.1).unwrap())
            .unwrap();

        let peak_r = radii[peak_idx];

        // Page-Thorne flux peaks at r ~ 49/6 M ~ 8.2M for Schwarzschild,
        // which is ~1.36 * r_isco. Allow generous tolerance since the
        // numerical integral slightly shifts the peak.
        assert!(
            peak_r < isco * 3.0,
            "Temperature peak at r={:.2} should be within 3x ISCO={:.2}",
            peak_r,
            isco
        );
        assert!(*peak_temp > 0.0, "Peak temperature should be positive");
    }
}
