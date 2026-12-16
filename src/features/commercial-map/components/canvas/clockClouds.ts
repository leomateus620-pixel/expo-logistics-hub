// The optional Ultra material substitutes this block only. Keep the common
// horizon, clock, rain and night composition outside the replaceable body.
export const daylightClouds = /* glsl */ `
      vec2 cloudUv = direction.xz / (max(0.0, altitude) + 0.18) * 0.012;
      vec2 solarDirection = normalize(vSunDirection.xz + vec2(0.0001));
      float body = texture2D(cloudNoise, cloudUv).r;
      float fringe = texture2D(cloudNoise, cloudUv * 3.7 + 0.24).r;
      float wisps = texture2D(cloudNoise, cloudUv * 12.3).r;
      float cloudField = body * 0.62 + fringe * 0.26 + wisps * 0.12;
      float cloudDensity = smoothstep(0.57, 0.75, cloudField)
        * cloudBand * min(0.94, authoredCloudOpacity * (1.3 + sunriseProgress * 1.4));
      float sunward = texture2D(cloudNoise, cloudUv + solarDirection * 0.0009).r;
      float rim = clamp(0.38 + 2.15 * (body - sunward) + 0.27 * fringe, 0.0, 1.0);
      float solarAlignment = pow(max(dot(direction, vSunDirection), 0.0), 5.0);
      vec3 cloudColor = mix(authoredCloudShade * 0.74, authoredCloudCool * 1.45, rim);
      cloudColor = mix(cloudColor, authoredCloudWarm, (1.0 - sunriseProgress) * solarAlignment * 0.72);
      composedSky = mix(composedSky, cloudColor, cloudDensity);
`;

/** A monochrome optical field, never a coloured background. The angular
 * projection is also used by the solar disc. The seam and zenith fade to
 * zero, so neither a turn nor a change of bearing can drag the clouds.
 */
export const clockCloudProjection = /* glsl */ `
  uniform sampler2D cloudFieldMap;
  uniform float cloudFieldWeight;
  vec2 cloudCoordinates(vec3 dir) {
    vec2 radial = vec2(dot(dir.xz, vec2(.52992, .84805)), dot(dir.xz, vec2(.84805, -.52992)));
    float yaw = dot(radial, radial) > .0001 ? atan(radial.x, radial.y) : 0.;
    float elevation = max(0., dir.y);
    return vec2(.5 + yaw * .318309886 + .095 * dir.x, .136 + elevation * (1.97 + .22 * radial.y));
  }
  float opticalDepth(vec2 uv) {
    float u = fract(uv.x);
    float envelope = smoothstep(.0, .062, min(u, 1. - u))
      * smoothstep(.138, .198, uv.y) * (1. - smoothstep(.83, .998, uv.y));
    // atan wraps by two tiles. Use the local footprint at that meridian,
    // otherwise the implicit mip calculation draws a vertical blurred line.
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= floor(dx.x + .5);
    dy.x -= floor(dy.x + .5);
    return max(textureGrad(cloudFieldMap, uv, dx, dy).r - .012, 0.) * envelope;
  }
`;

// The atmosphere contributes through each filament. Keep the thin ends
// translucent, even directly against the bright solar aureole.
export const clockCloudScattering = /* glsl */ `
  if (cloudFieldWeight > 0.) {
    vec2 cloudPoint = cloudCoordinates(direction);
    float density = opticalDepth(cloudPoint);
    float tangent = dot(solarDirection, vec2(-direction.z, direction.x));
    vec2 toSun = vec2(tangent * .32, (vSunDirection.y - altitude) * 2.);
    float upstream = opticalDepth(cloudPoint + toSun * .032);
    float edgeLight = max(0., density - upstream);
    float transmission = exp(-density * 4.6);
    float glow = min(1., .11 + .82 * facing + .18 * evening + .18 * aureole);
    vec3 diffuse = mix(vec3(.94,1.03,1.12), clock_cloudEdge * vec3(1.56,1.19,.82), glow);
    vec3 veil = twilightSky * .57 + clock_cloudShade * .28 + diffuse * (.55 + .9 * density);
    veil += clock_cloudEdge * edgeLight * (.16 + .62 * facing);
    vec3 bank = mix(twilightSky, veil, (1. - transmission) * twilight.z);
    twilightSky = mix(analyticClouds, bank, cloudFieldWeight);
  } else {
    twilightSky = analyticClouds;
  }
`;
