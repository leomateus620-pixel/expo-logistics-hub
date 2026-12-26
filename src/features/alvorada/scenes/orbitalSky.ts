// One opaque pass behind the planet. Project the limb in the same camera as
// the surface so the airglow follows the zoom, bank and changes in aspect.
export const skyVertexShader = `
  uniform vec3 sunDirection;
  uniform float earthRadius;
  uniform float travel;
  varying vec2 fieldUv;
  varying vec2 limb;
  varying vec2 lightAxis;

  void main() {
    vec2 projection = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    float aspect = projection.y / projection.x;
    float fieldAspect = 1728.0 / 896.0;
    vec2 crop = min(vec2(1.0), vec2(aspect / fieldAspect, fieldAspect / aspect)) * 0.94;
    // Keep the luminous centre beside the Earth even in a portrait crop.
    vec2 anchor = vec2(mix(0.24, 0.62, smoothstep(0.7, 1.9, aspect)), 0.5);
    fieldUv = uv * crop + (1.0 - crop) * anchor - vec2(0.032, -0.025) * travel;
    float range = dot(cameraPosition, cameraPosition) / (earthRadius * earthRadius);
    limb = position.xy / projection * sqrt(max(0.0, range - 1.0));
    lightAxis = normalize((mat3(viewMatrix) * sunDirection).xy);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

export const skyFragmentShader = `
  uniform sampler2D starField;
  uniform float fieldMix;
  uniform float opacity;
  varying vec2 fieldUv;
  varying vec2 limb;
  varying vec2 lightAxis;

  void main() {
    float radius = length(limb);
    float altitude = max(0.0, radius - 1.0);
    float incident = dot(limb, lightAxis) / (1.0 + altitude);
    float lit = smoothstep(-0.42, 0.96, incident);
    vec3 dark = vec3(0.0004, 0.0022, 0.0065);
    vec3 stars = texture2D(starField, fieldUv).rgb;
    vec3 sky = mix(dark, stars, fieldMix);
    // Thin blue limb, then a much fainter falloff into space. Both attenuate
    // on the night side. Only the short path facing the light catches white.
    float air = exp(-altitude * 85.0);
    float scatter = exp(-altitude * 12.5);
    vec3 airglow = vec3(0.075, 0.36, 0.95) * air + vec3(0.026, 0.115, 0.36) * scatter;
    sky += airglow * (0.022 + 0.96 * lit);
    sky += vec3(0.5, 0.48, 0.36) * air * pow(max(incident, 0.0), 12.0);
    // Keep the stars outside the limb as the surface fades into cloud cover.
    float outside = smoothstep(0.995, 1.0, radius);
    gl_FragColor = vec4(mix(dark, sky, opacity * outside), 1.0);
    #include <colorspace_fragment>
  }
`;
