// Shared shader pieces: brush noise, stepped gouache light, fog.
import * as THREE from 'three';

// Uniform objects shared by every material in the game, so one write updates them all.
export const shared = {
  uTime: { value: 0 },
  uBrush: { value: null },
  uHum: { value: 0 }, // 0 = normal, 1 = listening
  uFog: { value: new THREE.Color('#2b4467') },
  uFogRange: { value: new THREE.Vector2(14, 90) },
  uAmbTop: { value: new THREE.Color('#5b7ea8') },
  uAmbBot: { value: new THREE.Color('#2a2436') },
  uDirDir: { value: new THREE.Vector3(0.3, 0.7, 0.6).normalize() },
  uDirCol: { value: new THREE.Color('#000000') },
  uLPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, -50, 0)) },
  uLCol: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) },
  uLRad: { value: [6, 6, 6, 6] },
  uRim: { value: new THREE.Color('#7fb4d6') },
};

export const LIB = /* glsl */ `
uniform float uTime, uHum;
uniform sampler2D uBrush;
uniform vec3 uFog;
uniform vec2 uFogRange;
vec3 brushTri(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(6.0));
  w /= (w.x + w.y + w.z);
  vec3 a = texture2D(uBrush, p.zy * s).rgb, b = texture2D(uBrush, p.xz * s + .37).rgb,
       c = texture2D(uBrush, p.xy * s + .71).rgb;
  return a * w.x + b * w.y + c * w.z;
}
// light falls in soft-edged steps whose borders follow the brushwork
float steps(float x, float n) {
  x += (n - .5) * .17;
  float s = .40 * smoothstep(.03, .13, x) + .34 * smoothstep(.27, .37, x) + .26 * smoothstep(.60, .72, x);
  return mix(x, s, .62 * smoothstep(.0, .22, x));
}
vec3 fogged(vec3 c, float d) {
  float f = smoothstep(uFogRange.x, uFogRange.y, d);
  return mix(c, uFog, f * f);
}
vec3 humGrade(vec3 c, float keep) {
  float l = dot(c, vec3(.3, .59, .11));
  vec3 cold = mix(vec3(.010, .022, .045), vec3(.16, .42, .50), clamp(l * 1.15, 0., 1.));
  return mix(c, cold, uHum * (1. - keep));
}
float sq(float x) {
  return x * x;
}
`;

// Lamp light, moonlight and ambient for anything that moves. Needs world position W, normal N, view V.
export const DYN = /* glsl */ `
uniform vec3 uAmbTop, uAmbBot, uDirDir, uDirCol, uRim;
uniform vec3 uLPos[4], uLCol[4];
uniform float uLRad[4];
void lampLight(vec3 W, vec3 N, vec3 V, float ao, float n, float wrap, float gloss, float skin, float pw,
               inout vec3 light, inout vec3 spec) {
  light = mix(uAmbBot, uAmbTop, N.y * .5 + .5) * mix(.35, 1., ao) * (.82 + .36 * n);
  spec = vec3(0.);
  float dl = dot(N, uDirDir);
  light += uDirCol * steps(clamp(dl * .86 + .14, 0., 1.) * mix(.6, 1., ao), n);
  if (gloss > 0.)
    spec += uDirCol * pow(max(dot(N, normalize(uDirDir + V)), 0.), 48.) * gloss;
  for (int i = 0; i < 4; i++) {
    vec3 L = uLPos[i] - W;
    float d = length(L);
    L /= d;
    float at = sq(clamp(1. - sq(sq(d / uLRad[i])), 0., 1.)) / (1. + d * d * .16);
    float k = clamp((dot(N, L) + wrap) / (1. + wrap), 0., 1.);
    light += uLCol[i] * steps(k * mix(.55, 1., ao), n) * at;
    if (skin > 0.)
      light += uLCol[i] * vec3(.34, .07, .03) * at * smoothstep(.0, .25, k) * smoothstep(.5, .2, k);
    if (gloss > 0.)
      spec += uLCol[i] * pow(max(dot(N, normalize(L + V)), 0.), pw) * at * gloss;
  }
}
vec3 rimLight(vec3 N, vec3 V, float ao, vec3 c) {
  float fr = pow(1. - max(dot(N, V), 0.), 2.6);
  return uRim * fr * mix(.25, 1., ao) * smoothstep(-.4, .5, N.y + .25 * N.x) * (.25 + c * 1.1);
}
`;
export const lin = `
vec3 lin(vec3 c) {
  return c * (c * (c * .305306 + .682172) + .012522878);
}
`;
