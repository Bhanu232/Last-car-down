// Rigged characters: data loading, skeleton, poses, faces, painted shading and floor shadows.
import * as THREE from 'three';
import { shared, LIB, DYN } from './glsl.js';

const NAMES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'jaw',
  'mouthL',
  'mouthR',
  'browL',
  'browR',
  'lidUL',
  'lidUR',
  'lidDL',
  'lidDR',
  'eyeL',
  'eyeR',
  'upArmL',
  'foreArmL',
  'handL',
  'upArmR',
  'foreArmR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
];
const PARENT = {
  spine: 'hips',
  chest: 'spine',
  neck: 'chest',
  head: 'neck',
  jaw: 'head',
  mouthL: 'head',
  mouthR: 'head',
  browL: 'head',
  browR: 'head',
  lidUL: 'head',
  lidUR: 'head',
  lidDL: 'head',
  lidDR: 'head',
  eyeL: 'head',
  eyeR: 'head',
  upArmL: 'chest',
  foreArmL: 'upArmL',
  handL: 'foreArmL',
  upArmR: 'chest',
  foreArmR: 'upArmR',
  handR: 'foreArmR',
  thighL: 'hips',
  shinL: 'thighL',
  footL: 'shinL',
  thighR: 'hips',
  shinR: 'thighR',
  footR: 'shinR',
};
const APOSE = THREE.MathUtils.degToRad(38),
  D = Math.PI / 180;
const clamp = THREE.MathUtils.clamp,
  damp = THREE.MathUtils.damp,
  lerp = THREE.MathUtils.lerp,
  smooth = THREE.MathUtils.smoothstep;

const SKIN_GLSL = /* glsl */ `
uniform mat4 uBones[28];
attribute vec4 aSi, aSw;
mat4 skinM() {
  return uBones[int(aSi.x)] * aSw.x + uBones[int(aSi.y)] * aSw.y + uBones[int(aSi.z)] * aSw.z +
         uBones[int(aSi.w)] * aSw.w;
}
`;

// Costume details painted in rest space, so edges stay crisp at any distance.
const PAINT = {
  edda: /* glsl */ `
if (m == 4) {
  float arm = dot(vec2(abs(p.x) - .158, p.y - 1.385), vec2(.6157, -.7880));
  float on = abs(p.x) > .205 ? smoothstep(.002, .0, abs(arm - .225) - .021)
                             : smoothstep(.0015, .0, abs(p.y - 1.152) - .025);
  float edge = abs(p.x) > .205 ? smoothstep(.0045, .0, abs(abs(arm - .225) - .026))
                               : smoothstep(.0040, .0, abs(abs(p.y - 1.152) - .030));
  c = mix(c, vec3(.36, .055, .03), edge * .8);
  c = mix(c, vec3(.86, .78, .55), on);
  if (p.z < -.02 && abs(p.x) < .075) {
    vec2 q = vec2(p.x, p.y - 1.292);
    float r = length(q);
    float ring = smoothstep(.0022, .0, abs(r - .040) - .0032);
    float pk = smoothstep(.002, -.001, max(abs(q.x) * 1.15 + q.y - .020, -q.y - .020));
    float cut = smoothstep(.002, -.001, max(abs(q.x - .012) * 1.3 + q.y - .004, -q.y - .020));
    c = mix(c, vec3(.86, .78, .55), max(ring, max(pk * .95 - cut * .0, .0)));
  }
  if (p.z > .09 && abs(p.x) < .0042 && p.y < 1.30)
    c = mix(c, vec3(.55, .48, .36), .85);
  c *= 1. - .28 * smoothstep(1.0, .84, p.y) * b.b;
}
if (m == 5) {
  float kn = smoothstep(.05, .03, length((p - vec3(sign(p.x) * .092, .485, .05)) * vec3(1., .75, .6)));
  c = mix(c, c * 1.45, kn * .8);
  c *= 1. - .25 * smoothstep(.35, .16, p.y);
}
if (m == 0 && p.y > 1.55) {
  float f = smoothstep(.62, .70, b.r) * smoothstep(.055, .02, abs(abs(p.x) - .024)) *
            smoothstep(.022, .006, abs(p.y - 1.578));
  c = mix(c, vec3(.42, .17, .09), f * .38);
}
`,
  anselm: /* glsl */ `
if (m == 4) {
  float arm = dot(vec2(abs(p.x) - .1737, p.y - 1.449), vec2(.6157, -.7880));
  float w = sin((p.x + p.y) * 430.) * sin((p.x - p.y) * 430.);
  c *= 1. + .055 * w;
  if (abs(p.x) > .24 && arm > .468)
    c = mix(c, vec3(.045, .075, .06), .75);
  if (p.z > .05 && p.y > 1.30 && abs(p.x) < .10 && ao > .0) {
    float l = abs(p.x) - .026 - (1.525 - p.y) * .16;
    c = mix(c, vec3(.05, .08, .066), smoothstep(.026, .018, abs(l)) * .0);
  }
  c *= 1. - .25 * smoothstep(.85, .60, p.y) * b.b;
}
if (m == 6 && p.y < 1.60) {
  float k = sin(atan(p.x, p.z) * 62. + p.y * 60.);
  c *= 1. + .16 * k;
  if (p.y < 1.345)
    c = mix(c, vec3(.80, .70, .50), step(.5, fract(p.y * 36.)) * .85);
}
if (m == 6 && p.y > 1.70) {
  float bd = smoothstep(.0015, .0, abs(p.y - 1.751) - .0028);
  c = mix(c, vec3(.62, .42, .14), bd * step(p.z, .092));
}
`,
  pell: /* glsl */ `
if (m == 4) {
  float arm = dot(vec2(abs(p.x) - .1448, p.y - 1.337), vec2(.6157, -.7880));
  if (p.z > .08 && abs(p.x) < .0042)
    c = mix(c, vec3(.30, .15, .04), .8);
  if (abs(p.x) > .2 && arm > .46)
    c = mix(c, vec3(.42, .22, .05), .7);
  c *= 1. - .22 * smoothstep(.95, .72, p.y) * b.b;
}
if (m == 6 && abs(p.y - 1.42) < .085 && length(p.xz) < .115) {
  float k = sin(atan(p.x, p.z) * 54.) * sin(p.y * 620.);
  c *= 1. + .18 * k;
}
if (m == 6 && p.z > .07 && p.y < 1.36) {
  float k = sin(p.x * 560.) * sin(p.y * 560.);
  c *= 1. + .14 * k;
  if (p.y < 1.27)
    c = mix(c, vec3(.86, .74, .48), step(.56, fract(p.y * 30.)) * .9);
}
`,
  none: '',
};

const FRAG = (paint) => /* glsl */ `
precision highp float;
${LIB}  ${DYN}
uniform vec3 uEyeL, uEyeR, uIris;
uniform float uAlpha, uShade;
uniform vec3 uCam;
varying vec3 vRest, vN, vW, vC;
varying float vAo;
varying float vMat;
void main() {
  int m = int(vMat + .5);
  vec3 p = vRest;
  float ao = vAo;
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  vec3 Fn = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(Fn, N) < 0.)
    Fn = -Fn;
  vec3 b = brushTri(p, abs(normalize(vN)), m == 0 ? 3.6 : 2.3), b2 = brushTri(p, abs(normalize(vN)), 9.);
  if (m != 2 && m != 3 && m != 0)
    N = normalize(mix(N, Fn, .22) + (b2.rgb - .5) * .16);
  if (m == 1)
    N = normalize(N + (b2.grb - .5) * .22);
  vec3 c = vC * vC * (vC * .305306 + .682172) + vC * .012522878;
${paint}
  float gloss = 0.;
  if (m == 2) {
    vec3 e = p.x > 0. ? uEyeL : uEyeR;
    vec3 d = normalize(p - e);
    float a = acos(clamp(d.z, -1., 1.));
    float ang = atan(d.y, d.x);
    vec3 scl = mix(vec3(.80, .77, .70), vec3(.50, .36, .33), smoothstep(.55, 1.15, a));
    float st = .78 + .44 * texture2D(uBrush, vec2(ang * .9, a * .35)).g;
    vec3 ir =
        uIris * st * mix(1.35, .62, smoothstep(.30, -.35, d.y * 2.2 + .1) * .0 + smoothstep(-.12, .22, d.y));
    ir = mix(ir, ir * .25, smoothstep(.40, .50, a));
    c = mix(ir, scl, smoothstep(.485, .525, a));
    c = mix(vec3(.012), c, smoothstep(.185, .215, a));
    ao *= mix(.42, 1., smoothstep(.40, -.02, d.y));
    gloss = 1.;
  }
  if (m == 9 || m == 7)
    gloss = m == 9 ? .55 : .12;
  c *= mix(1., .72 + .56 * b.g, m == 0 ? .30 : (m == 2 || m == 3 ? .0 : .85));
  c *= mix(1., .86 + .28 * b2.r, m == 0 ? .25 : .6);
  float n = b.g * .62 + b2.g * .38;
  if (m == 2)
    n = .5;
  if (m == 0 || m == 3)
    n = mix(.5, n, .34);
  vec3 light, spec;
  bool sk = m == 0 || m == 3;
  lampLight(vW, N, V, ao, n, sk ? .26 : .14, gloss, sk ? 1. : 0., m == 2 ? 90. : 36., light, spec);
  vec3 o = c * light;
  o += rimLight(N, V, ao, c) * (m == 2 ? .0 : .75);
  if (m == 2) {
    float g =
        smoothstep(.972, .984, dot(N, normalize(V + cross(vec3(0., 1., 0.), V) * -.30 + vec3(0., .36, 0.))));
    o += g * (uAmbTop * 1.1 + .12) * ao;
  }
  o += spec * .8;
  o *= uShade;
  o = humGrade(o, 0.);
  o = fogged(o, length(uCam - vW));
  gl_FragColor = vec4(o, uAlpha);
}
`;

const VERT = /* glsl */ `
${SKIN_GLSL}
attribute vec3 aCol;
attribute float aMat, aAo;
varying vec3 vRest, vN, vW, vC;
varying float vAo, vMat;
void main() {
  mat4 s = skinM();
  vec4 w = s * vec4(position, 1.);
  vW = w.xyz;
  vN = mat3(s) * normal;
  vRest = position;
  vC = aCol;
  vAo = aAo;
  vMat = aMat;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const SHADOW_V = /* glsl */ `
${SKIN_GLSL}
uniform vec4 uSun;
uniform float uFloor;
uniform vec3 uFoot;
varying float vD;
void main() {
  vec3 w = (skinM() * vec4(position, 1.)).xyz;
  float f = uFloor + .013;
  w.y = max(w.y, f);
  vec3 q = uSun.w > .5 ? uSun.xyz + (w - uSun.xyz) * ((uSun.y - f) / max(uSun.y - w.y, .25))
                       : w - uSun.xyz * ((w.y - f) / max(uSun.y, .2));
  q.y = f;
  vD = length(q.xz - uFoot.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}
`;
const SHADOW_F = /* glsl */ `
precision highp float;
varying float vD;
uniform float uStr;
uniform vec3 uTint;
void main() {
  gl_FragColor = vec4(uTint, uStr * smoothstep(3.4, .35, vD));
}
`;

function bytes(s, T) {
  const b = atob(s),
    u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new T(u.buffer);
}
const qa = new THREE.Quaternion(),
  qb = new THREE.Quaternion(),
  qc = new THREE.Quaternion(),
  eu = new THREE.Euler(),
  va = new THREE.Vector3(),
  vb = new THREE.Vector3(),
  vh = new THREE.Vector3(),
  mt = new THREE.Matrix4();

// ---- poses -------------------------------------------------------------------------------
// Angles are degrees. arm: s swing forward, a away from body, t twist, e elbow, r forearm roll, h wrist. leg: s forward, a out, k knee, f toe down.
export const rest = () => ({
  hy: 0,
  hx: 0,
  hz: 0,
  hips: [0, 0, 0],
  spine: [0, 0, 0],
  chest: [0, 0, 0],
  neck: [0, 0, 0],
  head: [0, 0, 0],
  armL: { s: 2, a: 9, t: 0, e: 14, r: 0, h: 4, y: 0 },
  armR: { s: 2, a: 9, t: 0, e: 14, r: 0, h: 4, y: 0 },
  legL: { s: 1, a: 2, t: 7, k: 3, f: 2 },
  legR: { s: 1, a: 2, t: 7, k: 3, f: 2 },
});
const WT = [27, 20, 4, -12, -22, -14, 14, 28],
  WK = [4, 17, 9, 7, 18, 50, 60, 22],
  WF = [-16, 3, 0, 5, 18, 26, -4, -14];
function key(a, p) {
  p = (((p % 1) + 1) % 1) * a.length;
  const i = Math.floor(p),
    t = p - i,
    n = a.length,
    q = (k) => a[(i + k + n) % n];
  const [w, x, y, z] = [q(-1), q(0), q(1), q(2)];
  return (
    0.5 * (2 * x + (y - w) * t + (2 * w - 5 * x + 4 * y - z) * t * t + (3 * x - w - 3 * y + z) * t * t * t)
  );
}
export const POSES = {
  idle(P, t, f) {
    const b = Math.sin(t * 1.45 + f.seed),
      w = Math.sin(t * 0.37 + f.seed * 2);
    P.spine[0] = 1.5 + b * 0.7;
    P.chest[0] = -1.2 - b * 0.9;
    P.hips[2] = w * 1.6;
    P.spine[2] = -w * 1.7;
    P.hx = w * 0.01;
    P.head[0] = 1 + b * 0.5;
    P.armL.a += b * 0.8 + Math.max(0, w) * 1.2;
    P.armR.a += b * 0.8 - Math.min(0, w) * 1.2;
    P.armL.e += w * 2;
    P.armR.e -= w * 2;
    P.armL.s += b * 0.8;
    P.armR.s += b * 0.8;
    P.legL.a = 3 + w * 1.4;
    P.legR.a = 3 - w * 1.4;
    P.legL.k += Math.max(0, w) * 5;
    P.legL.s += Math.max(0, w) * 3;
    P.legR.k += Math.max(0, -w) * 5;
    P.legR.s += Math.max(0, -w) * 3;
  },
  walk(P, t, f) {
    const p = f.stride,
      a = f.gait;
    P.legL = { s: key(WT, p) * a, a: 0, t: 4, k: key(WK, p) * a + 2, f: key(WF, p) * a };
    P.legR = { s: key(WT, p + 0.5) * a, a: 0, t: 4, k: key(WK, p + 0.5) * a + 2, f: key(WF, p + 0.5) * a };
    const s = Math.cos(p * 2 * Math.PI),
      s2 = Math.sin(p * 2 * Math.PI);
    P.armL.s = -s * 19 * a + 2;
    P.armR.s = s * 19 * a + 2;
    P.armL.e = 18 + Math.max(0, -s) * 16 * a;
    P.armR.e = 18 + Math.max(0, s) * 16 * a;
    P.armL.a = P.armR.a = 8;
    P.hips[1] = -s * 5 * a;
    P.chest[1] = s * 7 * a;
    P.hips[2] = s2 * 2.2 * a;
    P.spine[2] = -s2 * 2.4 * a;
    P.spine[0] = 3.5 * a;
    P.head[1] = -s * 2 * a;
    P.hx = s2 * 0.012 * a;
  },
  sit(P, t, f) {
    const b = Math.sin(t * 1.3 + f.seed);
    P.sit = 1;
    P.spine[0] = 7 + b;
    P.chest[0] = 3 - b;
    P.head[0] = 3;
    P.legL = { s: 84, a: 5, t: 3, k: 82, f: 0 };
    P.legR = { s: 82, a: 5, t: 3, k: 86, f: 0 };
    P.armL = { s: 30, a: 4, t: 12, e: 52, r: 24, h: 6, y: 0 };
    P.armR = { s: 32, a: 4, t: 12, e: 50, r: 24, h: 6, y: 0 };
  },
  cup(P, t, f) {
    POSES.sit(P, t, f);
    P.armL = { s: 15, a: 17, t: 33, e: 86, r: 20, h: 0, y: 0 };
    P.armR = { s: 15, a: 17, t: 33, e: 86, r: 20, h: 0, y: 0 };
  },
  lean(P, t, f) {
    POSES.idle(P, t, f);
    P.spine[0] = 16;
    P.chest[0] = 9;
    P.head[0] = -14;
    P.armL = { s: 48, a: 12, t: 10, e: 22, r: 20, h: -40, y: 0 };
    P.armR = { s: 48, a: 12, t: 10, e: 22, r: 20, h: -40, y: 0 };
  },
  work(P, t, f) {
    POSES.idle(P, t, f);
    const w = Math.sin(t * 3.1);
    P.spine[0] = 15;
    P.chest[0] = 10;
    P.head[0] = 9;
    P.armL = { s: 44, a: 10, t: 14, e: 44, r: 14, h: 0, y: 0 };
    P.armR = { s: 52 + w * 7, a: 12, t: 18, e: 38 - w * 10, r: 10, h: w * 9, y: 0 };
  },
  hands(P, t, f) {
    POSES.idle(P, t, f);
    P.armL = { s: 6, a: 20, t: 38, e: 62, r: 0, h: 8, y: 0 };
    P.armR = { s: 6, a: 20, t: 38, e: 62, r: 0, h: 8, y: 0 };
  }, // hands in pockets
  back(P, t, f) {
    POSES.idle(P, t, f);
    P.armL = { s: -24, a: 9, t: 26, e: 42, r: 30, h: 4, y: 0 };
    P.armR = { s: -24, a: 9, t: 26, e: 42, r: 30, h: 4, y: 0 };
    P.chest[0] -= 3;
  },
  fold(P, t, f) {
    POSES.idle(P, t, f);
    P.armL = { s: 30, a: 2, t: 62, e: 92, r: 18, h: 0, y: 0 };
    P.armR = { s: 38, a: 2, t: 60, e: 94, r: 16, h: 0, y: 0 };
  },
  listen(P, t, f) {
    POSES.idle(P, t, f);
    P.armR = { s: 110, a: -12, t: 11, e: 132, r: 0, h: 0, y: 0 };
    P.head[2] = -6;
    P.head[0] += 4;
    P.head[1] = -4;
    P.spine[0] += 5;
  },
  rail(P, t, f) {
    POSES.idle(P, t, f);
    P.spine[0] = 12;
    P.chest[0] = 6;
    P.head[0] = -8;
    P.armL = { s: 34, a: 16, t: 24, e: 48, r: 10, h: -22, y: 0 };
    P.armR = { s: 34, a: 16, t: 24, e: 48, r: 10, h: -22, y: 0 };
  },
  hold(P, t, f) {
    POSES.idle(P, t, f);
    P.armR = { s: 26, a: 6, t: 22, e: 84, r: 22, h: 0, y: 0 };
  },
  ring(P, t, f) {
    POSES.idle(P, t, f);
    P.armR = { s: 128 + Math.sin(t * 9) * 9, a: 8, t: 0, e: 26, r: 0, h: 0, y: 0 };
    P.head[0] = -8;
  },
};
// short gestures laid over a pose while someone talks
export const GESTURES = {
  open: (P, e) => {
    mixArm(P.armR, { s: 24, a: 16, t: -18, e: 74, r: -34, h: -8 }, e);
    mixArm(P.armL, { s: 20, a: 16, t: -18, e: 66, r: -34, h: -8 }, e * 0.8);
  },
  one: (P, e) => mixArm(P.armR, { s: 30, a: 12, t: -8, e: 82, r: -20, h: -6 }, e),
  left: (P, e) => mixArm(P.armL, { s: 28, a: 14, t: -8, e: 78, r: -20, h: -6 }, e),
  chest: (P, e) => mixArm(P.armR, { s: 15, a: 18, t: 38, e: 125, r: 8, h: 4 }, e),
  point: (P, e) => mixArm(P.armR, { s: 64, a: 10, t: 0, e: 20, r: 0, h: 0 }, e),
  neck: (P, e) => {
    mixArm(P.armR, { s: 102, a: -8, t: 12, e: 138, r: 0, h: 4 }, e);
    P.head[0] += 8 * e;
    P.head[2] += 5 * e;
  },
  shrug: (P, e) => {
    mixArm(P.armR, { s: 14, a: 24, t: -30, e: 70, r: -40, h: -14, y: 12 }, e);
    mixArm(P.armL, { s: 14, a: 24, t: -30, e: 70, r: -40, h: -14, y: 12 }, e);
    P.head[2] += 5 * e;
  },
  nod: (P, e, t) => {
    P.head[0] += Math.sin(t * 8) * 6 * e;
  },
  shake: (P, e, t) => {
    P.head[1] += Math.sin(t * 7) * 9 * e;
  },
  down: (P, e) => {
    P.head[0] += 17 * e;
    P.neck[0] += 6 * e;
    P.chest[0] += 4 * e;
  },
  up: (P, e) => {
    P.head[0] -= 12 * e;
  },
  tilt: (P, e) => {
    P.head[2] += 9 * e;
  },
};
function mixArm(A, B, e) {
  for (const k in B) A[k] = lerp(A[k] || 0, B[k], e);
}

const FACES = {
  // brow raise, brow inner lift, smile, lid openness, lower lid
  neutral: [0, 0, 0, 1, 0],
  warm: [0.15, 0.15, 0.75, 0.92, 0.35],
  smile: [0.35, 0.2, 1.2, 0.85, 0.6],
  sad: [0.1, 1.0, -0.55, 0.8, 0.1],
  worry: [0.35, 1.1, -0.35, 1.1, 0.1],
  stern: [-0.8, -0.5, -0.35, 0.85, 0.3],
  angry: [-1.2, -0.8, -0.6, 0.9, 0.4],
  shock: [1.2, 0.5, -0.1, 1.4, -0.2],
  tired: [-0.1, 0.4, -0.2, 0.62, 0.2],
  wry: [0.4, -0.1, 0.5, 0.82, 0.3],
  think: [0.35, 0.2, -0.1, 0.9, 0.2],
  soft: [0.1, 0.6, 0.25, 0.84, 0.3],
};

export class Rig {
  constructor(data) {
    this.data = data;
    this.name = data.name;
    this.seed = data.name.length * 1.7 + data.name.charCodeAt(0);
    const J = { ...data.joints },
      [hx, hy, hz] = data.hc,
      k = data.hs,
      q = (x, y, z) => [hx + x * k, hy + y * k, hz + z * k];
    J.jaw = q(0, -0.018, 0.006);
    J.mouthL = q(0.0245, -0.0645, 0.072);
    J.mouthR = q(-0.0245, -0.0645, 0.072);
    J.browL = q(0.03, 0.03, 0.07);
    J.browR = q(-0.03, 0.03, 0.07);
    for (const [n, s] of [
      ['L', 1],
      ['R', -1],
    ])
      for (const b of ['lidU', 'lidD', 'eye']) J[b + n] = q(s * 0.0315, 0, 0.0595);
    this.root = new THREE.Group();
    this.bones = {};
    this.restPos = J;
    this.mats = NAMES.map(() => new THREE.Matrix4());
    for (const n of NAMES) {
      const b = new THREE.Object3D();
      b.name = n;
      const p = J[n],
        pp = PARENT[n] ? J[PARENT[n]] : [0, 0, 0];
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      b.userData.rest = b.position.clone();
      (PARENT[n] ? this.bones[PARENT[n]] : this.root).add(b);
      this.bones[n] = b;
    }
    this.cur = rest();
    this.pose = 'idle';
    this.t = this.seed;
    this.stride = 0;
    this.gait = 0;
    this.walkMix = 0;
    this.gest = null;
    this.face = [0, 0, 0, 1, 0];
    this.faceTo = FACES.neutral;
    this.jaw = 0;
    this.talk = 0;
    this.blink = 0;
    this.nextBlink = 1.5;
    this.look = null;
    this.lookY = 0;
    this.lookP = 0;
    this.lookW = 1;
    this.eyeY = 0;
    this.eyeP = 0;
    this.floor = 0;
    this.seat = 0.46;
    this.snap = true;
    this.qz = {
      L: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), APOSE),
      R: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -APOSE),
    };
    this.legLen = J.thighL[1] - J.footL[1];
    this.speed = 0;
    this.shoulderY = 0;
  }
  setFace(n) {
    this.faceTo = FACES[n] || FACES.neutral;
  }
  gesture(n, dur = 1.9) {
    if (GESTURES[n]) this.gest = { f: GESTURES[n], t: 0, dur };
  }
  setPose(n) {
    this.pose = n;
  }
  get pos() {
    return this.root.position;
  }
  headPos(out = new THREE.Vector3()) {
    return this.bones.head.getWorldPosition(out).add(vh.set(0, 0.075 * this.data.hs * this.root.scale.y, 0));
  }
  update(dt) {
    this.t += dt;
    const t = this.t,
      sp = this.speed;
    const wm = clamp(sp / 0.7, 0, 1);
    this.walkMix = damp(this.walkMix, wm, 9, dt);
    this.gait = damp(this.gait, clamp(sp / 1.5, 0.55, 1.28), 6, dt);
    const len = ((1.42 * Math.max(0.5, this.gait) * this.data.height) / 1.72) * this.root.scale.y;
    this.stride += (sp * dt) / len;
    const A = rest();
    (POSES[this.pose] || POSES.idle)(A, t, this);
    if (this.gest) {
      const g = this.gest;
      g.t += dt;
      const e = smooth(g.t, 0, 0.38) * (1 - smooth(g.t, g.dur - 0.5, g.dur));
      g.f(A, e, g.t);
      if (g.t > g.dur) this.gest = null;
    }
    if (this.talk > 0.01) {
      A.head[0] += Math.sin(t * 5.3) * 1.3 * this.talk;
      A.head[1] += Math.sin(t * 2.1 + 1) * 1.8 * this.talk;
      A.head[2] += Math.sin(t * 1.7) * 1.2 * this.talk;
      A.chest[1] += Math.sin(t * 1.3) * 1.4 * this.talk;
    }
    const C = this.cur,
      k = this.snap ? 1 : 1 - Math.exp(-dt * 8);
    const mix = (o, a) => {
      for (const n in a) {
        if (typeof a[n] === 'object') mix((o[n] ??= {}), a[n]);
        else o[n] = lerp(o[n] ?? a[n], a[n], k);
      }
    };
    A.sit = A.sit || 0;
    mix(C, A);
    let P = C;
    if (this.walkMix > 0.002) {
      const W = rest();
      POSES.walk(W, t, this);
      P = structuredClone(C);
      const m = this.walkMix;
      const mx = (o, a) => {
        for (const n in a) {
          if (typeof a[n] === 'object') mx(o[n], a[n]);
          else o[n] = lerp(o[n] ?? 0, a[n], m);
        }
      };
      if (
        this.pose === 'hold' ||
        this.pose === 'hands' ||
        this.pose === 'back' ||
        this.pose === 'fold' ||
        this.pose === 'listen'
      ) {
        W.armR = P.armR;
        if (this.pose !== 'hold' && this.pose !== 'listen') W.armL = P.armL;
      }
      mx(P, W);
    }
    this.apply(P, dt);
    this.snap = false;
  }
  apply(P, dt) {
    const B = this.bones,
      set = (b, x, y, z) => b.quaternion.setFromEuler(eu.set(x * D, y * D, z * D, 'YXZ'));
    set(B.hips, ...P.hips);
    set(B.spine, ...P.spine);
    set(B.chest, ...P.chest);
    for (const n of ['L', 'R']) {
      const s = n === 'L' ? 1 : -1,
        a = P['arm' + n],
        l = P['leg' + n],
        Q = this.qz[n];
      qa.setFromEuler(eu.set(-a.s * D, 0, s * a.a * D, 'ZXY'));
      qb.setFromAxisAngle(va.set(0, 1, 0), -s * a.t * D);
      qa.multiply(qb);
      B['upArm' + n].quaternion.copy(qa).multiply(qb.copy(Q).invert());
      B['upArm' + n].position.copy(B['upArm' + n].userData.rest);
      B['upArm' + n].position.y += (a.y || 0) * 0.0022;
      qa.setFromEuler(eu.set(-a.e * D, -s * a.r * D, 0, 'XYZ'));
      B['foreArm' + n].quaternion.copy(Q).multiply(qa).multiply(qb.copy(Q).invert());
      qa.setFromEuler(eu.set(0, -s * a.r * 0.5 * D, -s * a.h * D, 'YXZ'));
      B['hand' + n].quaternion.copy(Q).multiply(qa).multiply(qb.copy(Q).invert());
      B['thigh' + n].quaternion.setFromEuler(eu.set(-l.s * D, s * l.t * D, s * l.a * D, 'ZXY'));
      B['shin' + n].quaternion.setFromEuler(eu.set(l.k * D, 0, 0));
      B['foot' + n].quaternion.setFromEuler(eu.set(l.f * D, 0, -s * l.a * 0.6 * D));
    }
    // gaze: chest, neck and head share the turn; eyes lead
    let ty = 0,
      tp = 0;
    const R = this.root;
    R.updateMatrixWorld(true);
    if (this.look && this.lookW > 0) {
      if (this.look.isVector3) va.copy(this.look);
      else this.look.headPos(va);
      this.headPos(vb);
      va.sub(vb);
      const yaw = Math.atan2(va.x, va.z) - R.rotation.y;
      ty = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      tp = -Math.atan2(va.y, Math.hypot(va.x, va.z));
      if (Math.abs(ty) > 1.75) {
        ty = 0;
        tp = 0;
      }
      ty = clamp(ty, -1.12, 1.12) * this.lookW;
      tp = clamp(tp, -0.5, 0.5) * this.lookW;
    }
    const kk = this.snap ? 1 : 1 - Math.exp(-dt * 5);
    this.lookY = lerp(this.lookY, ty, kk);
    this.lookP = lerp(this.lookP, tp, kk);
    const y = this.lookY / D,
      p = this.lookP / D;
    set(B.neck, P.neck[0] + p * 0.3, P.neck[1] + y * 0.32, P.neck[2]);
    set(B.head, P.head[0] + p * 0.5, P.head[1] + y * 0.5, P.head[2] - y * 0.03);
    const ks = this.snap ? 1 : 1 - Math.exp(-dt * 16);
    const drift = Math.sin(this.t * 0.9 + this.seed) * Math.sin(this.t * 2.3);
    this.eyeY = lerp(this.eyeY, clamp(ty - this.lookY * 0.8, -0.5, 0.5) + drift * 0.025, ks);
    this.eyeP = lerp(this.eyeP, clamp(tp - this.lookP * 0.8, -0.3, 0.3), ks);
    // face
    const F = this.face,
      kf = this.snap ? 1 : 1 - Math.exp(-dt * 7);
    for (let i = 0; i < 5; i++) F[i] = lerp(F[i], this.faceTo[i], kf);
    this.nextBlink -= dt;
    if (this.nextBlink < 0) {
      this.blink = 1;
      this.nextBlink = 1.8 + Math.abs(Math.sin(this.t * 13.7)) * 3.6;
    }
    this.blink = Math.max(0, this.blink - dt * 6.5);
    const bl = Math.sin(clamp(this.blink, 0, 1) * Math.PI);
    const op = clamp(F[3], 0.1, 1.5),
      up = (1 - op) * 22 + bl * 44 * Math.min(1, op + 0.15) + clamp(this.eyeP / D, -14, 18) * 0.55,
      dn = -F[4] * 7 - bl * 5 + clamp(this.eyeP / D, -10, 10) * 0.2;
    for (const n of ['L', 'R']) {
      const s = n === 'L' ? 1 : -1;
      B['lidU' + n].rotation.set(up * D, 0, 0);
      B['lidD' + n].rotation.set(dn * D, 0, 0);
      B['eye' + n].rotation.set(this.eyeP, this.eyeY, 0);
      const br = B['brow' + n],
        m = B['mouth' + n],
        S = this.data.hs;
      br.position.copy(br.userData.rest);
      br.position.y += (F[0] * 0.0042 + this.talk * Math.sin(this.t * 3.1) * 0.0006) * S;
      br.position.z += 0.0004;
      br.rotation.set(0, 0, -s * F[1] * 15 * D * (F[1] > 0 ? 1 : 1.3));
      br.position.y += F[1] * 0.0008;
      m.position.copy(m.userData.rest);
      m.position.y += F[2] * 0.0036 * S;
      m.position.x += s * F[2] * 0.0022 * S;
      m.position.z -= Math.max(0, F[2]) * 0.0014 * S;
      m.position.y -= this.jaw * 0.003 * S;
      m.position.x -= s * this.jaw * 0.0018 * S;
    }
    const want =
      this.talk *
      (0.26 +
        0.38 * Math.abs(Math.sin(this.t * 8.3)) * (0.55 + 0.45 * Math.sin(this.t * 3.7 + 1)) +
        0.22 * Math.abs(Math.sin(this.t * 13.1 + 0.7)));
    this.jaw = lerp(this.jaw, want, this.snap ? 1 : 1 - Math.exp(-dt * 24));
    B.jaw.rotation.set(this.jaw * 15 * D, 0, 0);
    // plant the lower foot (or the seat) on the floor
    B.hips.position.copy(B.hips.userData.rest);
    B.hips.position.x += P.hx || 0;
    B.hips.position.z += P.hz || 0;
    R.updateMatrixWorld(true);
    let low = 9;
    for (const n of ['footL', 'footR']) {
      va.set(0, (-0.085 * this.data.height) / 1.72, -0.05).applyMatrix4(B[n].matrixWorld);
      low = Math.min(low, va.y);
      va.set(0, (-0.085 * this.data.height) / 1.72, 0.135).applyMatrix4(B[n].matrixWorld);
      low = Math.min(low, va.y);
    }
    const drop = (low - R.position.y) / R.scale.y,
      sit = P.sit || 0,
      hipSeat = this.restPos.hips[1] - (this.seat + 0.115);
    B.hips.position.y -= lerp(drop, hipSeat, sit);
    B.hips.position.y += P.hy || 0;
    R.updateMatrixWorld(true);
    for (let i = 0; i < NAMES.length; i++) {
      const p = this.restPos[NAMES[i]];
      this.mats[i].copy(B[NAMES[i]].matrixWorld).multiply(mt.makeTranslation(-p[0], -p[1], -p[2]));
    }
  }
}

export class Figure extends Rig {
  constructor(data, scene) {
    super(data);
    const g = (this.geo = new THREE.BufferGeometry()),
      S = data.scale,
      i16 = bytes(data.pos, Int16Array),
      f = new Float32Array(i16.length);
    for (let i = 0; i < f.length; i++) f[i] = i16[i] * S;
    g.setAttribute('position', new THREE.BufferAttribute(f, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(bytes(data.nrm, Int8Array), 3, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(bytes(data.col, Uint8Array), 3, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(bytes(data.mat, Uint8Array), 1));
    g.setAttribute('aAo', new THREE.BufferAttribute(bytes(data.ao, Uint8Array), 1, true));
    g.setAttribute('aSi', new THREE.BufferAttribute(bytes(data.si, Uint8Array), 4));
    g.setAttribute('aSw', new THREE.BufferAttribute(bytes(data.sw, Uint8Array), 4, true));
    g.setIndex(new THREE.BufferAttribute(bytes(data.idx, data.n > 65535 ? Uint32Array : Uint16Array), 1));
    const [hx, hy, hz] = data.hc,
      k = data.hs,
      e = (s) => new THREE.Vector3(hx + s * 0.0315 * k, hy, hz + 0.0595 * k);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG(PAINT[data.name] || ''),
      uniforms: {
        ...shared,
        uBones: { value: this.mats },
        uEyeL: { value: e(1) },
        uEyeR: { value: e(-1) },
        uIris: { value: new THREE.Color(data.iris) },
        uAlpha: { value: 1 },
        uShade: { value: 1 },
        uCam: { value: new THREE.Vector3() },
      },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = (r, s, c) => this.mat.uniforms.uCam.value.setFromMatrixPosition(c.matrixWorld);
    scene.add(this.mesh);
    scene.add(this.root);
    this.shMat = new THREE.ShaderMaterial({
      vertexShader: SHADOW_V,
      fragmentShader: SHADOW_F,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      stencilWrite: true,
      stencilFunc: THREE.EqualStencilFunc,
      stencilRef: 0,
      stencilZPass: THREE.IncrementStencilOp,
      uniforms: {
        uBones: { value: this.mats },
        uSun: { value: new THREE.Vector4(0, 3, 0, 1) },
        uFloor: { value: 0 },
        uFoot: { value: this.root.position },
        uStr: { value: 0.42 },
        uTint: { value: new THREE.Color('#0b1024') },
      },
    });
    this.shadow = new THREE.Mesh(g, this.shMat);
    this.shadow.frustumCulled = false;
    this.shadow.renderOrder = 2;
    scene.add(this.shadow);
  }
  set visible(v) {
    this.mesh.visible = this.shadow.visible = v;
    this._v = v;
  }
  get visible() {
    return this.mesh.visible;
  }
}

// Sound-ghosts: a body drawn as drifting specks, re-enacting a memory.
const GHOST_V = /* glsl */ `
${SKIN_GLSL}
uniform float uTime, uForm, uPx;
attribute float aR;
varying float vA;
varying float vR;
void main() {
  vec4 w = skinM() * vec4(position, 1.);
  float r = aR, t = uTime;
  vec3 o = vec3(sin(r * 91. + t * 1.3 + w.y * 5.), cos(r * 57. + t * .9 + w.x * 4.), sin(r * 131. - t * 1.1));
  float loose = mix(1.4, .010, smoothstep(0., 1., clamp(uForm * 1.5 - r * .5, 0., 1.)));
  w.xyz += o * loose * (.35 + r);
  w.y += (1. - uForm) * (r - .3) * 1.2;
  vec4 v = viewMatrix * w;
  gl_Position = projectionMatrix * v;
  gl_PointSize = max(1., uPx * (.62 + 1.25 * fract(r * 17.)) / max(-v.z, .5));
  vA = clamp(uForm * 1.6 - r * .4, 0., 1.) * (.55 + .45 * sin(t * 3. + r * 40.));
  vR = r;
}
`;
const GHOST_F = /* glsl */ `
precision highp float;
varying float vA, vR;
uniform vec3 uTintA, uTintB;
void main() {
  vec2 q = gl_PointCoord - .5;
  float a = smoothstep(.5, .12, length(q));
  vec3 c = mix(uTintA, uTintB, step(.72, vR));
  gl_FragColor = vec4(c * a * vA * .62, a * vA);
}
`;
export class Ghost extends Rig {
  constructor(data, scene) {
    super(data);
    const g = (this.geo = new THREE.BufferGeometry()),
      S = data.scale,
      i16 = bytes(data.pos, Int16Array),
      f = new Float32Array(i16.length);
    for (let i = 0; i < f.length; i++) f[i] = i16[i] * S;
    let n = f.length / 3;
    const r = new Float32Array(n);
    for (let i = 0; i < n; i++) r[i] = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.5 + 0.5;
    g.setAttribute('position', new THREE.BufferAttribute(f, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    g.setAttribute('aSi', new THREE.BufferAttribute(bytes(data.si, Uint8Array), 4));
    g.setAttribute('aSw', new THREE.BufferAttribute(bytes(data.sw, Uint8Array), 4, true));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: GHOST_V,
      fragmentShader: GHOST_F,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: {
        uTime: shared.uTime,
        uBones: { value: this.mats },
        uForm: { value: 0 },
        uPx: { value: 9 },
        uTintA: { value: new THREE.Color('#ff6a3c') },
        uTintB: { value: new THREE.Color('#ffd79a') },
      },
    });
    this.mesh = new THREE.Points(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
    scene.add(this.mesh);
    scene.add(this.root);
    this.form = 0;
    this.formTo = 0;
  }
  update(dt) {
    super.update(dt);
    this.form = damp(this.form, this.formTo, 1.6, dt);
    this.mat.uniforms.uForm.value = this.form;
    this.mat.uniforms.uPx.value = Ghost.px || 9;
    this.mesh.visible = this.form > 0.01 || this.formTo > 0;
  }
}
