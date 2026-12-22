export const BLACKBODY_CHUNK = `
  // Planckian locus in CIE 1960 UCS (Krystek's rational approximation).
  // Convert u,v to XYZ with Y=1, then to linear sRGB under D65. Normalize
  // chromaticity separately from the bolometric intensity of the disk.
  vec3 blackbody(float temp) {
      float t = clamp(temp, 1000.0, 40000.0)*0.001;
      float u = (0.860117757 + t*(0.154118254 + 0.128641212*t)) /
                (1.0 + t*(0.842420235 + 0.708145163*t));
      float v = (0.317398726 + t*(0.0422806245 + 0.0420481691*t)) /
                (1.0 + t*(-0.0289741816 + 0.161456053*t));
      float x = 1.5*u/v;
      float z = (2.0 - 0.5*u)/v - 5.0;
      vec3 rgb = vec3(3.2406*x - 1.5372 - 0.4986*z,
                     -0.9689*x + 1.8758 + 0.0415*z,
                      0.0557*x - 0.2040 + 1.0570*z);
      return max(rgb, 0.0)/max(max(rgb.r,rgb.g),rgb.b);
  }
`;
