// The station, the mountain and the weather.
import * as THREE from 'three';
import { shared, LIB, DYN, lin } from './glsl.js';

const bytes = (s, T) => {
  const b = atob(s),
    u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new T(u.buffer);
};
export const MOON = new THREE.Vector3(-0.42, 0.62, 1).normalize();
export const DOCK = new THREE.Vector3(-12.7, 0.02, 3.22);
const C = (h) => new THREE.Color(h);

function geometry(d) {
  const g = new THREE.BufferGeometry(),
    i16 = bytes(d.pos, Int16Array),
    p = new Float32Array(i16.length);
  for (let i = 0; i < p.length; i++) p[i] = i16[i] * d.scale;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(bytes(d.nrm, Int8Array), 3, true));
  g.setAttribute('aUv', new THREE.BufferAttribute(bytes(d.uv, Int16Array), 2));
  g.setAttribute('aCol', new THREE.BufferAttribute(bytes(d.col, Uint8Array), 3, true));
  g.setAttribute('aLay', new THREE.BufferAttribute(bytes(d.lay, Uint8Array), 1));
  g.setAttribute('aGls', new THREE.BufferAttribute(bytes(d.gls, Uint8Array), 1));
  if (d.uv1) g.setAttribute('aUv1', new THREE.BufferAttribute(bytes(d.uv1, Uint16Array), 2, true));
  if (d.ao) g.setAttribute('aAo', new THREE.BufferAttribute(bytes(d.ao, Uint8Array), 1, true));
  g.setIndex(new THREE.BufferAttribute(bytes(d.idx, d.n > 65535 ? Uint32Array : Uint16Array), 1));
  return g;
}
// light groups: sky, moon, hall, platform, fire, winch room
export const light = {
  uOn: { value: [1, 1, 1, 1, 1, 1] },
  uScale: { value: [1, 1, 1, 1, 1, 1] },
  uSkyT: { value: C('#6f9fd0') },
  uMoonT: { value: C('#b9d8ea') },
};
const surf = { uSurf: { value: null }, uDecal: { value: null }, uLA: { value: null }, uLB: { value: null } };
const SURFACE = /* glsl */ `
uniform highp sampler2DArray uSurf;
uniform sampler2D uDecal; ${lin}
vec3 warm(float l) {
  return l * mix(vec3(1.10, .40, .17), vec3(1.12, .80, .50), smoothstep(.02, .75, l));
}
vec3 surface(int lay, vec2 uv, vec3 vc) {
  vec3 c = lin(vc);
  if (lay < 12) {
    vec3 t = texture(uSurf, vec3(uv, float(lay))).rgb * 2.;
    return c * mix(t, t * t, .55);
  }
  if (lay == 20)
    return c * lin(texture2D(uDecal, uv / 8.).rgb) * .94;
  return c;
}
vec3 shine(vec3 N, vec3 V, float g, vec3 c, vec3 L, float n) {
  vec3 r = reflect(-V, N);
  float f = pow(1. - max(dot(N, V), 0.), 3.);
  float e = smoothstep(.25, .95, r.y + n * .35 - .15) * .9 + smoothstep(.0, -.8, r.y) * .12;
  return g > 2.5 ? (c * 2.2 * e + .05 * f) * (L * .9 + .06) : (vec3(.10) * e + .18 * f) * L;
}
`;
const VS = (dyn) => /* glsl */ `
attribute vec2 aUv;
attribute vec3 aCol;
attribute float aLay, aGls; ${dyn ? 'attribute float aAo; varying float vAo;' : 'attribute vec2 aUv1; varying vec2 vLm;'}
varying vec2 vUv;
varying vec3 vC, vN, vW, vP;
flat varying float vLay, vGls;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  vP = position;
  vN = mat3(modelMatrix) * normal;
  vUv = aUv / 2048.;
  vC = aCol;
  vLay = aLay;
  vGls = aGls; ${dyn ? 'vAo=aAo;' : 'vLm=vec2(aUv1.x,1.-aUv1.y);'}
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const STATIC_F = /* glsl */ `
precision highp float; ${LIB}  ${SURFACE}
uniform sampler2D uLA, uLB;
uniform float uOn[6], uScale[6];
uniform vec3 uSkyT, uMoonT;
varying vec2 vUv, vLm;
varying vec3 vC, vN, vW, vP;
flat varying float vLay, vGls;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  int lay = int(vLay + .5);
  vec3 c = surface(lay, vUv, vC);
  vec3 b = brushTri(vW, N, .42), b2 = brushTri(vW, N, 1.7);
  float n = b.g * .6 + b2.g * .4, keep = 0.;
  if (vGls > 8.5) {
    vec3 g1 = brushTri(vW * vec3(1., .8, 1.) + 3., N, .034), g2 = brushTri(vW, N, .115);
    float r = smoothstep(.0, .075, .735 + (g1.g - .5) * .62 + (g1.b - .5) * .40 + (g2.g - .5) * .22 - N.y);
    vec3 rk = vec3(.105, .125, .185) *
              mix(vec3(1.), texture(uSurf, vec3(vW.xz * .12 + vW.y * .17, 7.)).rgb * 2., .9);
    c = mix(c, rk, r);
  }
  vec3 a = texture2D(uLA, vLm).rgb, d = texture2D(uLB, vLm).rgb;
  a *= a;
  d *= d;
  float s = a.x * uScale[0] * uOn[0], m = a.y * uScale[1] * uOn[1], h = a.z * uScale[2] * uOn[2],
        p = d.x * uScale[3] * uOn[3],
        f = d.y * uScale[4] * uOn[4] * (.86 + .14 * sin(uTime * 7.3) * sin(uTime * 3.1 + 1.)),
        w = d.z * uScale[5] * uOn[5];
  vec3 o;
  if (lay == 21) {
    float g = vW.x < -10.9 && vW.z < -5. ? uOn[5] : (vW.x < -7.2 ? uOn[3] : (vC.g < .75 ? uOn[4] : uOn[2]));
    o = lin(vC) * mix(.10, 2.6, g);
    keep = .5;
  } else {
    if (vW.z < -5.2 && vW.x > -10.9 && vW.x < -2.4 && vW.y < 4.6 && vW.z > -11.4) {
      m *= 2.6;
      s *= 2.2;
      p *= 1.7;
      f *= 1.5;
    }
    float l = s + m + h + p + f + w, q = steps(l * 1.05, n) / 1.05 / max(l, 1e-3);
    q = mix(1., q, .6 * smoothstep(.03, .30, l));
    vec3 L = (s * uSkyT + m * uMoonT * 1.25 + warm(h) + warm(p) * vec3(.95, 1.0, 1.06) +
              f * vec3(1.5, .52, .16) + warm(w)) *
             q;
    o = c * L * (.86 + .28 * b2.b);
    if (vGls > .5 && vGls < 8.)
      o += shine(normalize(N + (b2 - .5) * .25), V, vGls, c, L, n);
    if (lay == 4 && vGls < 8.) {
      float sp = smoothstep(.93, .99, fract(sin(dot(floor(vW * 90.), vec3(12.98, 78.23, 37.7))) * 43758.5));
      float vw =
          pow(max(dot(reflect(-V, normalize(N + (b2 - .5) * 1.6)), normalize(vec3(-.42, .62, 1.))), 0.), 8.);
      o += sp * vw * (L * 1.8) * smoothstep(14., 3., length(cameraPosition - vW));
    }
  }
  o = humGrade(o, keep * (1. - uHum * .6));
  gl_FragColor = vec4(fogged(o, length(cameraPosition - vW)), 1.);
}
`;
const PROP_F = /* glsl */ `
precision highp float; ${LIB}  ${DYN}  ${SURFACE}
uniform float uGlow, uPick, uShade;
varying vec2 vUv;
varying vec3 vC, vN, vW, vP;
varying float vAo;
flat varying float vLay, vGls;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  int lay = int(vLay + .5);
  vec3 c = surface(lay, vUv, vC);
  vec3 b = brushTri(vP, N, .6), b2 = brushTri(vP, N, 2.2);
  float n = b.g * .6 + b2.g * .4;
  vec3 o;
  if (!gl_FrontFacing)
    N = -N;
  if (lay == 21)
    o = lin(vC) * mix(.10, 2.6, uGlow);
  else {
    vec3 L, S;
    lampLight(vW, N, V, vAo, n, .12, vGls > 2.5 ? .8 : (vGls > .5 ? .25 : 0.), 0., 40., L, S);
    o = c * L * (.86 + .28 * b2.b) + S * mix(vec3(.6), c * 2., vGls > 2.5 ? 1. : 0.);
    if (vGls > .5)
      o += shine(normalize(N + (b2 - .5) * .2), V, vGls, c, L, n);
    o += rimLight(N, V, vAo, c) * .35;
  }
  o *= uShade;
  o += uPick * vec3(1., .62, .30) * (.10 + .5 * pow(1. - max(dot(N, V), 0.), 2.));
  o = humGrade(o, 0.);
  gl_FragColor = vec4(fogged(o, length(cameraPosition - vW)), 1.);
}
`;

const SKY_F = /* glsl */ `
precision highp float;
varying vec3 vD;
uniform sampler2D uBrush;
uniform vec3 uZen, uMid, uHor, uGlowC;
uniform float uStar, uTime, uHum, uDusk;
uniform vec3 uMoon;
float h(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}
vec3 bs(vec3 d, vec2 k, float t) {
  float a = atan(d.x, d.z), b = atan(-d.x, -d.z);
  return mix(texture2D(uBrush, vec2(b * k.x + .37 + t, d.y * k.y)).rgb,
             texture2D(uBrush, vec2(a * k.x + t, d.y * k.y)).rgb, smoothstep(-.18, .18, d.z));
}
void main() {
  vec3 d = normalize(vD);
  float n = bs(d, vec2(.60, 2.1), 0.).g * .6 + bs(d, vec2(1.85, 4.9), 0.).g * .4;
  float y = d.y + (n - .5) * .085;
  vec3 c = mix(uHor, uMid, smoothstep(-.02, .24, y));
  c = mix(c, uZen, smoothstep(.18, .72, y));
  float g = pow(max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(-.9, 0., .45))), 0.), 3.);
  c = mix(c, uGlowC, g * smoothstep(.34, -.04, y) * uDusk);
  float cl = bs(d, vec2(.42, 2.4), uTime * .0006).b * .6 + bs(d, vec2(.9, 5.), -uTime * .0009).g * .4;
  float cb = smoothstep(.52, .68, cl) * smoothstep(.02, .14, d.y) * smoothstep(.52, .22, d.y);
  c = mix(c, mix(uHor, uMid, .35) * 1.25 + uGlowC * .25 * uDusk * g, cb * .55);
  vec3 cell = floor(d * 130.);
  float s = h(cell);
  vec3 f = fract(d * 130.) - .5;
  float st = smoothstep(.988, .9995, s) * smoothstep(.32, .05, length(f));
  c += st * uStar * (.6 + .4 * sin(uTime * 2. + s * 900.)) * vec3(.9, .95, 1.) * smoothstep(.02, .3, d.y) *
       (1. - cb);
  float md = acos(clamp(dot(d, uMoon), -1., 1.));
  float mo = smoothstep(.0305, .0285, md + (n - .5) * .0016);
  float cr = texture2D(uBrush, (d.xy - uMoon.xy) * 9.).b;
  c = mix(c, vec3(1.35, 1.28, 1.05) * (.82 + .35 * cr), mo * uStar * (1. - cb * .4));
  c += vec3(.42, .55, .62) * exp(-md * 7.) * .34 * uStar;
  float l = dot(c, vec3(.3, .59, .11));
  c = mix(c, vec3(.010, .03, .055) + l * vec3(.12, .34, .42), uHum);
  gl_FragColor = vec4(c, 1.);
}
`;
const PEAK_F = /* glsl */ `
precision highp float;
varying vec3 vW, vN;
varying float vSnow, vRid;
uniform sampler2D uBrush;
uniform vec3 uLit, uShd, uRock, uHor, uGlowC;
uniform float uDusk, uHum, uFar;
uniform vec3 uMoon;
void main() {
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  if (N.y < 0.)
    N = -N;
  float s = 1. / uFar;
  vec3 b = texture2D(uBrush, vW.xy * s * 2.2).rgb * .5 + texture2D(uBrush, vW.zy * s * 2.2 + .3).rgb * .5;
  float n = b.g;
  float m = smoothstep(.06, .30, dot(N, uMoon) + (n - .5) * .35),
        w = smoothstep(.05, .42, dot(N, normalize(vec3(-.9, .32, .45))) + (n - .5) * .4);
  float sn = smoothstep(.42, .58, vSnow + N.y * .42 - .12 + (n - .5) * .5);
  vec3 snow = mix(uShd, uLit, m) + uGlowC * w * uDusk * .75;
  vec3 rock = uRock * (.55 + .55 * m) + uGlowC * w * uDusk * .22;
  vec3 c = mix(rock, snow, sn) * (.88 + .24 * b.b);
  float d = length(vW - cameraPosition);
  c = mix(c, uHor, clamp(d / uFar, 0., 1.) * .62 * smoothstep(260., -200., vW.y) + clamp(d / 2100., 0., .42));
  float l = dot(c, vec3(.3, .59, .11));
  c = mix(c, vec3(.008, .024, .045) + l * vec3(.10, .30, .38), uHum);
  gl_FragColor = vec4(c, 1.);
}
`;

const n2 = (() => {
  const p = new Float32Array(65536);
  let s = 77;
  for (let i = 0; i < 65536; i++) {
    s = (s * 16807) % 2147483647;
    p[i] = s / 2147483647;
  }
  const h = (x, y) => p[((x & 255) + ((y & 255) << 8)) & 65535];
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j,
      u = f * f * (3 - 2 * f),
      v = g * g * (3 - 2 * g);
    return (
      (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
    );
  };
})();
const ridged = (x, y) => {
  let s = 0,
    a = 0.55,
    w = 1;
  for (let o = 0; o < 5; o++) {
    let r = 1 - Math.abs(n2(x, y) * 2 - 1);
    r = r * r * (1.45 - 0.45 * r);
    s += r * a * w;
    w = Math.min(1, r * 1.6);
    x = x * 2.07 + 11.3;
    y = y * 2.07 + 5.1;
    a *= 0.5;
  }
  return s;
};

export class World {
  constructor(scene) {
    this.scene = scene;
    this.props = {};
    this.cables = [];
  }
  build(data, tex) {
    const { surfaces, decals, la, lb, brush } = tex;
    brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
    brush.anisotropy = 4;
    shared.uBrush.value = brush;
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512 * 12;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(surfaces, 0, 0);
    const px = x.getImageData(0, 0, 512, 512 * 12).data;
    const arr = new THREE.DataArrayTexture(new Uint8Array(px.buffer), 512, 512, 12);
    arr.format = THREE.RGBAFormat;
    arr.wrapS = arr.wrapT = THREE.RepeatWrapping;
    arr.minFilter = THREE.LinearMipmapLinearFilter;
    arr.magFilter = THREE.LinearFilter;
    arr.generateMipmaps = true;
    arr.anisotropy = 8;
    arr.needsUpdate = true;
    surf.uSurf.value = arr;
    decals.flipY = false;
    decals.anisotropy = 8;
    decals.needsUpdate = true;
    surf.uDecal.value = decals;
    for (const t of [la, lb]) {
      t.flipY = false;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
    }
    surf.uLA.value = la;
    surf.uLB.value = lb;
    data.lightScale.forEach((v, i) => (light.uScale.value[i] = v));
    this.staticMat = new THREE.ShaderMaterial({
      vertexShader: VS(false),
      fragmentShader: STATIC_F,
      uniforms: { ...shared, ...surf, ...light },
    });
    this.station = new THREE.Mesh(geometry(data.world), this.staticMat);
    this.station.frustumCulled = false;
    this.scene.add(this.station);
    this.colliders = data.colliders;
    this.propGeo = {};
    for (const k in data.props) this.propGeo[k] = geometry(data.props[k]);
    const P = (n, k, x, y, z, ry = 0) => {
      const m = this.prop(k);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      this.props[n] = m;
      return m;
    };
    P('car', 'car', DOCK.x, DOCK.y, DOCK.z);
    P('wheel', 'wheel', -13.35, 1.72, -9.55);
    P('rucksack', 'rucksack', -2.35, 0.455, 1.35, 0.3);
    P('mug', 'mug', 4.42, 0.703, 1.62, 2.2);
    P('doorL', 'doorA', -7.15, 0, 1.09, Math.PI / 2);
    P('doorR', 'doorA', -7.15, 0, -1.09, -Math.PI / 2);
    P('deck', 'deckdoor', 4.92, 0, 4.5);
    P('winchdoor', 'winchdoor', -15.23, 0, -5.15);
    P('shedL', 'sheddoor', -9.75, 0, -5.06);
    P('shedR', 'sheddoor', -8.55, 0, -5.06);
    P('hour', 'hourhand', -6.885, 3.02, 0, Math.PI / 2);
    P('minute', 'minhand', -6.878, 3.02, 0, Math.PI / 2);
    P('lever', 'lever', -15.72, 0.95, -6.72, 2.06);
    P('key', 'key', 6.925, 1.62, -3.182, Math.PI / 2);
    P('shoe', 'shoe', -10.4, 0.96, -7.38, 1.2);
    P('ticket', 'ticket', 0, -5, 0);
    this.props.ticket.visible = false;
    if (this.propGeo.cardoor) P('cardoor', 'cardoor', DOCK.x, DOCK.y, DOCK.z);
    this.car = this.props.car;
    this.sky();
    this.peaks();
    this.valley();
    this.glass();
    this.snow();
    this.halos();
    this.shafts();
    this.lines();
    this.time(0);
    this.clock(22, 40);
  }
  prop(k) {
    const m = new THREE.Mesh(
      this.propGeo[k],
      new THREE.ShaderMaterial({
        vertexShader: VS(true),
        fragmentShader: PROP_F,
        side: k === 'car' ? THREE.DoubleSide : THREE.FrontSide,
        uniforms: { ...shared, ...surf, uGlow: { value: 1 }, uPick: { value: 0 }, uShade: { value: 1 } },
      }),
    );
    this.scene.add(m);
    return m;
  }
  sky() {
    const U = (this.skyU = {
      uBrush: shared.uBrush,
      uZen: { value: C('#000') },
      uMid: { value: C('#000') },
      uHor: { value: C('#000') },
      uGlowC: { value: C('#000') },
      uStar: { value: 0 },
      uDusk: { value: 1 },
      uTime: shared.uTime,
      uHum: shared.uHum,
      uMoon: { value: MOON },
    });
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: U,
        fragmentShader: SKY_F,
        vertexShader: `
varying vec3 vD;
void main() {
  vD = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
  gl_Position = p.xyww;
  gl_Position.z = p.w * .99999;
}
`,
      }),
    );
    this.dome.renderOrder = -5;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);
    this.peakU = {
      uBrush: shared.uBrush,
      uLit: { value: C('#000') },
      uShd: { value: C('#000') },
      uRock: { value: C('#000') },
      uHor: U.uHor,
      uGlowC: U.uGlowC,
      uDusk: U.uDusk,
      uHum: shared.uHum,
      uMoon: U.uMoon,
    };
  }
  peaks() {
    const ring = (r0, r1, na, nr, base, hgt, fr, seed, far, gap) => {
      const P = [],
        S = [],
        I = [];
      for (let j = 0; j <= nr; j++)
        for (let i = 0; i <= na; i++) {
          const a = (i / na) * Math.PI * 2,
            t = j / nr,
            r = r0 + (r1 - r0) * t,
            x = Math.sin(a) * r,
            z = Math.cos(a) * r;
          const open = gap
            ? 1 - gap * Math.exp(-((Math.atan2(Math.sin(a + 0.06), Math.cos(a + 0.06)) / 0.42) ** 2))
            : 1;
          const rd = ridged(x * fr + seed, z * fr + seed * 1.7),
            env = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) * (0.55 + 0.75 * n2(a * 2.3 + seed, seed));
          const y = base + rd * hgt * env * open * 1.35 - (1 - t) * 60;
          P.push(x, y, z);
          S.push(((y - base) / hgt) * 0.8 + 0.12);
        }
      for (let j = 0; j < nr; j++)
        for (let i = 0; i < na; i++) {
          const a = j * (na + 1) + i,
            b = a + 1,
            c = a + na + 1,
            d = c + 1;
          if ((i + j) % 2) I.push(a, b, c, b, d, c);
          else I.push(a, b, d, a, d, c);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
      g.setIndex(I);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { ...this.peakU, uFar: { value: far } },
          fragmentShader: PEAK_F,
          vertexShader: `
attribute float aS;
varying vec3 vW, vN;
varying float vSnow, vRid;
void main() {
  vW = (modelMatrix * vec4(position, 1.)).xyz;
  vSnow = aS;
  vRid = 0.;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}
`,
        }),
      );
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    this.ranges = [
      ring(170, 470, 190, 26, -270, 205, 0.0046, 3.1, 520, 0.94),
      ring(520, 960, 200, 22, -340, 430, 0.0023, 9.4, 1050, 0.84),
      ring(1000, 1650, 210, 18, -380, 690, 0.00135, 21.7, 1750, 0.52),
    ];
  }
  valley() {
    const N = 900,
      P = new Float32Array(N * 3),
      A = new Float32Array(N);
    let k = 0;
    const put = (x, z, s) => {
      if (k >= N) return;
      P[k * 3] = x;
      P[k * 3 + 1] = -318 + n2(x * 0.02, z * 0.02) * 10;
      P[k * 3 + 2] = z;
      A[k++] = s;
    };
    let s = 5;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 520; i++) {
      const a = R() * 6.283,
        r = Math.pow(R(), 0.7) * 120;
      put(-20 + Math.cos(a) * r * 1.5, 620 + Math.sin(a) * r, 0.6 + R());
    }
    for (let i = 0; i < 230; i++) {
      const t = i / 230;
      put(-260 + t * 520 + Math.sin(t * 9) * 42, 460 + Math.sin(t * 6.1) * 90 + t * 60, 0.5 + R() * 0.4);
    }
    for (let i = 0; i < 140; i++) put(-330 + R() * 620, 420 + R() * 430, 0.3 + R() * 0.5);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P.slice(0, k * 3), 3));
    g.setAttribute('aS', new THREE.BufferAttribute(A.slice(0, k), 1));
    this.townU = { uOn: { value: 0 }, uTime: shared.uTime, uHum: shared.uHum, uPx: { value: 900 } };
    this.town = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.townU,
        vertexShader: `
attribute float aS;
uniform float uPx, uTime;
varying float vA;
void main() {
  vec4 v = viewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * v;
  float s = aS * 5.2 * uPx / -v.z;
  gl_PointSize = clamp(s, 1.6, 60.);
  vA = min(1., s / 1.6) * (.75 + .25 * sin(uTime * 1.7 + position.x));
}
`,
        fragmentShader: `
precision highp float;
varying float vA;
uniform float uOn, uHum;
void main() {
  float r = length(gl_PointCoord - .5);
  vec3 c = mix(vec3(1., .66, .30), vec3(.2, .6, .7), uHum);
  gl_FragColor = vec4(c * smoothstep(.5, .05, r) * vA * uOn * 1.5, 1.);
}
`,
      }),
    );
    this.town.frustumCulled = false;
    this.scene.add(this.town);
    const f = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 1700, 40, 30),
      new THREE.ShaderMaterial({
        uniforms: { ...this.peakU, uFar: { value: 900 } },
        fragmentShader: PEAK_F,
        vertexShader: `
varying vec3 vW, vN;
varying float vSnow, vRid;
void main() {
  vW = (modelMatrix * vec4(position, 1.)).xyz;
  vSnow = .25 + .5 * sin(vW.x * .031 + sin(vW.z * .017) * 3.) * sin(vW.z * .027);
  vRid = 0.;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}
`,
      }),
    );
    f.rotation.x = -Math.PI / 2;
    f.position.set(0, -324, 700);
    this.scene.add(f);
  }
  glass() {
    const X = [-7, -5.25, -3.5, -1.75, 0, 1.75, 3.5, 4.85],
      q = [];
    const pane = (x0, x1, y0, y1, z = 4.5) =>
      q.push([
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
      ]);
    for (let i = 0; i < 7; i++) {
      pane(X[i], X[i + 1], 0.52, 2.58);
      pane(X[i], X[i + 1], 2.66, 4.52);
    }
    pane(4.85, 6.15, 2.66, 4.52);
    pane(6.15, 7, 0.52, 2.58);
    pane(6.15, 7, 2.66, 4.52);
    const P = [],
      U = [],
      I = [];
    q.forEach((c, i) => {
      c.forEach((v) => P.push(...v));
      U.push(0, 0, 1, 0, 1, 1, 0, 1);
      I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    this.glassU = {
      uBrush: shared.uBrush,
      uHall: { value: 1 },
      uHum: shared.uHum,
      uFrost: { value: 0.7 },
      uSkyT: light.uSkyT,
    };
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: this.glassU,
        vertexShader: `
varying vec2 vUv;
varying vec3 vW;
void main() {
  vUv = uv;
  vW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`,
        fragmentShader: /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vW;
uniform sampler2D uBrush;
uniform float uHall, uHum, uFrost;
uniform vec3 uSkyT;
void main() {
  vec2 e = min(vUv, 1. - vUv);
  vec3 b = texture2D(uBrush, vW.xy * .9).rgb, b2 = texture2D(uBrush, vW.xy * 3.1 + .4).rgb;
  float ed = min(e.x * 1.4, e.y);
  float fr = smoothstep(.26, .0, ed + (b.g - .5) * .26 + (b2.g - .5) * .10) * uFrost *
             smoothstep(1.05, .2, vUv.y + .2 * (b.b - .5));
  vec3 V = normalize(vW - cameraPosition), R = reflect(V, vec3(0., 0., 1.));
  vec3 c = vec3(0.);
  float inside = step(cameraPosition.z, 4.5);
  float fz = .05 + .5 * pow(1. - abs(V.z), 4.);
  for (int i = 0; i < 3; i++) {
    vec3 L = vec3(-4.2 + 4.2 * float(i), 2.88, .15) - vW;
    float d = length(L);
    float a = acos(clamp(dot(R, L / d), -1., 1.));
    c += vec3(1., .72, .38) * smoothstep(.17 / d * 1.15, .17 / d * .85, a + (b2.g - .5) * .012) * fz * 5. *
         uHall * inside;
    c += vec3(1., .6, .3) * exp(-a * 7.) * fz * .35 * uHall * inside;
  }
  c += vec3(.9, .55, .28) * fz * .10 * uHall * inside;
  vec3 ic = mix(vec3(.50, .66, .78), vec3(1., .78, .52), .35 * uHall) * (.30 + .35 * b2.g);
  float al = fr * .62;
  c = mix(c, ic, al);
  float l = dot(c, vec3(.33));
  c = mix(c, l * vec3(.3, .9, 1.), uHum * .8);
  gl_FragColor = vec4(c, al);
}
`,
      }),
    );
    m.renderOrder = 4;
    this.scene.add(m);
  }
  snow() {
    const N = 2600,
      P = new Float32Array(N * 3),
      S = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      P[i * 3] = n2(i * 1.3, 0.5) * 40;
      P[i * 3 + 1] = n2(i * 2.1, 7.5) * 22;
      P[i * 3 + 2] = n2(i * 0.7, 3.5) * 40;
      S[i] = n2(i * 3.3, 9.5);
      P[i * 3] = Math.random() * 40;
      P[i * 3 + 1] = Math.random() * 22;
      P[i * 3 + 2] = Math.random() * 40;
      S[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    this.snowU = {
      uTime: shared.uTime,
      uPx: { value: 900 },
      uAmt: { value: 1 },
      uCol: { value: C('#cfe2ee') },
      uHum: shared.uHum,
      uWind: { value: new THREE.Vector2(1.1, 0.5) },
      uIn: { value: new THREE.Matrix4() },
      uCarOn: { value: 0 },
    };
    this.flakes = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.snowU,
        vertexShader: /* glsl */ `
attribute float aS;
uniform float uTime, uPx, uAmt, uCarOn;
uniform vec2 uWind;
uniform mat4 uIn;
varying float vA;
bool ib(vec3 p, vec3 a, vec3 b) {
  return all(greaterThan(p, a)) && all(lessThan(p, b));
}
void main() {
  vec3 B = vec3(40., 22., 40.);
  float t = uTime;
  vec3 p = position;
  p.y -= t * (.55 + aS * .75);
  p.xz += uWind * t * (.7 + aS * .5) + vec2(sin(t * .9 + aS * 40.), cos(t * .7 + aS * 60.)) * .35;
  vec3 o = cameraPosition - B * .5;
  p = o + mod(p - o, B);
  float a = step(aS * .999, uAmt);
  if (ib(p, vec3(-7.3, -1., -11.6), vec3(7.4, 5.6, 4.65)) ||
      ib(p, vec3(-17.4, -1., -11.), vec3(-7., 6.6, 2.4)))
    a = 0.;
  else if (ib(p, vec3(-17.4, -1., 2.3), vec3(-7., 6.4, 5.4)))
    a *= smoothstep(2.4, 5.2, p.z) * .8;
  vec3 q = (uIn * vec4(p, 1.)).xyz;
  if (uCarOn > .5 && ib(q, vec3(-1.1, .05, -1.7), vec3(1.1, 2.4, 1.7)))
    a = 0.;
  vec4 v = viewMatrix * vec4(p, 1.);
  float d = -v.z;
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp((.022 + .03 * aS) * uPx / max(d, .3), 1., 26.);
  vA = a * smoothstep(.35, 1.4, d) * smoothstep(20., 11., d) * (.45 + .55 * aS);
}
`,
        fragmentShader: `
precision highp float;
varying float vA;
uniform vec3 uCol;
void main() {
  float r = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .16, r) * vA;
  if (a < .01)
    discard;
  gl_FragColor = vec4(uCol, a * .85);
}
`,
      }),
    );
    this.flakes.frustumCulled = false;
    this.flakes.renderOrder = 6;
    this.scene.add(this.flakes);
  }
  halos() {
    const L = [
      [-4.2, 2.88, 0.15, 1.5, 2],
      [0, 2.88, 0.15, 1.5, 2],
      [4.2, 2.88, 0.15, 1.5, 2],
      [5.83, 1.4, -2.32, 0.6, 2],
      [-15.6, 4.5, -3.9, 1.7, 3],
      [-9.2, 4.5, -2.6, 1.7, 3],
      [5.82, 0.42, 0.05, 0.8, 4],
      [-8.43, 0.655, -10.4, 0.5, 4],
      [-14.9, 3.33, -7.3, 0.95, 5],
      [-12.3, 3.33, -8.6, 0.95, 5],
      [-15.69, 1.24, -6.66, 0.5, 5],
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        L.flatMap((l) => l.slice(0, 3)),
        3,
      ),
    );
    g.setAttribute(
      'aR',
      new THREE.Float32BufferAttribute(
        L.map((l) => l[3]),
        1,
      ),
    );
    g.setAttribute(
      'aG',
      new THREE.Float32BufferAttribute(
        L.map((l) => l[4]),
        1,
      ),
    );
    this.haloU = { uPx: { value: 900 }, uOn: light.uOn, uTime: shared.uTime, uHum: shared.uHum };
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.haloU,
        vertexShader: `
attribute float aR, aG;
uniform float uPx, uOn[6], uTime;
varying float vA, vF;
void main() {
  vec4 v = viewMatrix * vec4(position, 1.);
  float d = -v.z;
  v.xyz *= 1. - min(.25, d * .3) / max(d, .3);
  gl_Position = projectionMatrix * v;
  gl_PointSize = min(aR * uPx / max(d, .4), 900.);
  vF = step(3.5, aG) * step(aG, 4.5);
  vA = uOn[int(aG)] * smoothstep(.2, 1.4, d) * (1. - vF * .2 * sin(uTime * 7.3) * sin(uTime * 3.1 + 1.));
}
`,
        fragmentShader: `
precision highp float;
varying float vA, vF;
uniform float uHum;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = pow(max(1. - r, 0.), 2.4) * .42;
  vec3 c = mix(vec3(1., .66, .32), vec3(1., .42, .14), vF);
  c = mix(c, vec3(.15, .5, .6), uHum * .8);
  gl_FragColor = vec4(c * a * vA, 1.);
}
`,
      }),
    );
    m.renderOrder = 7;
    m.frustumCulled = false;
    this.scene.add(m);
  }
  shafts() {
    // moonlight falling through the shed roof light
    const d = MOON.clone().multiplyScalar(-1),
      P = [],
      U = [],
      I = [];
    const T = 4.4 / -d.y;
    let k = 0;
    for (let i = 0; i < 9; i++) {
      const x = -6.85 + i * 0.315,
        a = [x, 4.4, -9.2],
        b = [x, 4.4, -7.4],
        e = (p) => {
          let t = T;
          if (p[2] + d.z * t < -11.15) t = (-11.15 - p[2]) / d.z;
          return [p[0] + d.x * t, 4.4 + d.y * t, p[2] + d.z * t];
        };
      P.push(...a, ...b, ...e(b), ...e(a));
      U.push(0, 0, 1, 0, 1, 1, 0, 1);
      I.push(k, k + 1, k + 2, k, k + 2, k + 3);
      k += 4;
    }
    for (let i = 0; i < 9; i++) {
      const z = -9.2 + i * 0.225,
        a = [-6.9, 4.4, z],
        b = [-4.3, 4.4, z],
        e = (p) => {
          let t = T;
          if (p[2] + d.z * t < -11.15) t = (-11.15 - p[2]) / d.z;
          return [p[0] + d.x * t, 4.4 + d.y * t, p[2] + d.z * t];
        };
      P.push(...a, ...b, ...e(b), ...e(a));
      U.push(0, 0, 1, 0, 1, 1, 0, 1);
      I.push(k, k + 1, k + 2, k, k + 2, k + 3);
      k += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    this.shaftU = { uBrush: shared.uBrush, uTime: shared.uTime, uA: { value: 1 }, uC: light.uMoonT };
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.shaftU,
        vertexShader: `
varying vec2 vUv;
varying vec3 vW;
void main() {
  vUv = uv;
  vW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`,
        fragmentShader: `
precision highp float;
varying vec2 vUv;
varying vec3 vW;
uniform sampler2D uBrush;
uniform float uTime, uA;
uniform vec3 uC;
void main() {
  float n = texture2D(uBrush, vW.xz * .5 + vec2(uTime * .01, 0.)).b;
  float a = smoothstep(0., .16, vUv.x) * smoothstep(1., .84, vUv.x) * (1. - vUv.y * .65) * (.4 + n);
  gl_FragColor = vec4(uC * a * .021 * uA, 1.);
}
`,
      }),
    );
    m.renderOrder = 5;
    this.scene.add(m);
  }
  // height of the track rope below the station, by distance south of the dock
  static rope(z) {
    const S = [
      [3, 5.24],
      [70, -26],
      [230, -112],
      [430, -214],
      [640, -312],
    ];
    if (z <= 3) return 5.24;
    for (let i = 0; i < S.length - 1; i++)
      if (z <= S[i + 1][0]) {
        const [a, p] = S[i],
          [b, q] = S[i + 1],
          t = (z - a) / (b - a);
        return p + (q - p) * t - (b - a) * 0.052 * 4 * t * (1 - t);
      }
    return -312;
  }
  lines() {
    const mat = new THREE.LineBasicMaterial({ color: '#10151f' });
    for (const dx of [-0.75, -0.2, 0.75]) {
      const p = [];
      for (let z = 3; z < 640; z += z < 40 ? 1.5 : 6)
        p.push(
          new THREE.Vector3(DOCK.x + dx * (z < 6 ? 1 : 1), World.rope(z) + (dx === -0.2 ? -0.25 : 0), z),
        );
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), mat);
      l.frustumCulled = false;
      this.scene.add(l);
    }
    const tube = (dx, r, dy) => {
      const p = [];
      for (let z = 1.5; z < 72; z += 2.2) p.push(new THREE.Vector3(DOCK.x + dx, World.rope(z) + dy, z));
      const m = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 60, r, 5),
        new THREE.MeshBasicMaterial({ color: '#141a26' }),
      );
      m.frustumCulled = false;
      this.scene.add(m);
    };
    tube(0, 0.026, 0);
    tube(-0.75, 0.02, 0.1);
    tube(0.75, 0.02, 0.1);
    this.towers = [
      [70, -26],
      [230, -112],
      [430, -214],
    ].map(([z, y]) => {
      const t = this.prop('tower');
      t.position.set(DOCK.x, y - 0.85, z);
      t.frustumCulled = false;
      return t;
    });
  }
  clock(h, m) {
    this.now = h * 60 + m;
    const a = (m / 60) * Math.PI * 2,
      b = (((h % 12) + m / 60) / 12) * Math.PI * 2;
    this.props.minute.rotation.set(0, Math.PI / 2, 0);
    this.props.minute.rotateZ(-a);
    this.props.hour.rotation.set(0, Math.PI / 2, 0);
    this.props.hour.rotateZ(-b);
  }
  /** 0 = last of the dusk, 1 = deep night */
  time(t) {
    this.night = t;
    const mix = (a, b, o) => o.copy(C(a)).lerp(C(b), t),
      U = this.skyU,
      K = this.peakU;
    mix('#22407a', '#0b1533', U.uZen.value);
    mix('#5b82ad', '#1c3560', U.uMid.value);
    mix('#d7a58f', '#37577f', U.uHor.value);
    mix('#f08a55', '#6b5a86', U.uGlowC.value);
    U.uStar.value = 0.25 + 0.75 * t;
    U.uDusk.value = 1 - t * 0.92;
    mix('#b9c6dc', '#a9c6dc', K.uLit.value);
    mix('#4d6796', '#1f3966', K.uShd.value);
    mix('#3f4c74', '#1a2a4f', K.uRock.value);
    mix('#7ba3d6', '#4a78b8', light.uSkyT.value);
    mix('#c9b8c8', '#a8d0ea', light.uMoonT.value);
    light.uOn.value[0] = 1.0 - 0.38 * t;
    light.uOn.value[1] = 0.42 + 0.5 * t;
    mix('#8fa3c0', '#2f4c74', shared.uFog.value);
    shared.uFogRange.value.set(24, 260);
    this.townU.uOn.value = 0.55 + 0.6 * t;
    mix('#e6e8f0', '#bcd6ea', this.snowU.uCol.value);
  }
  resize(h, fov) {
    const k = h / (2 * Math.tan((fov * Math.PI) / 360));
    this.townU.uPx.value = k;
    this.snowU.uPx.value = k;
    this.haloU.uPx.value = k;
  }
}
