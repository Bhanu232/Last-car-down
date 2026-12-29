// Frame finishing: glow, focus blur, colour grade, brush-edge wobble, letterbox.
import * as THREE from 'three';
import { shared } from './glsl.js';

const V = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;
const mk = (f, u) =>
  new THREE.ShaderMaterial({
    vertexShader: V,
    fragmentShader: 'precision highp float; varying vec2 vUv;\n' + f,
    uniforms: u,
    depthTest: false,
    depthWrite: false,
  });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    const half = THREE.HalfFloatType;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.Camera();
    const o = {
      type: half,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };
    this.main = new THREE.WebGLRenderTarget(4, 4, {
      type: half,
      samples: 4,
      stencilBuffer: true,
      depthBuffer: true,
    });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type);
    this.main.depthTexture.format = THREE.DepthStencilFormat;
    this.a = new THREE.WebGLRenderTarget(4, 4, o);
    this.b = new THREE.WebGLRenderTarget(4, 4, o);
    this.c = new THREE.WebGLRenderTarget(4, 4, o);
    this.d = new THREE.WebGLRenderTarget(4, 4, o);
    this.bright = mk(
      `
uniform sampler2D t;
uniform vec2 px;
void main() {
  vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      c += min(texture2D(t, vUv + vec2(x, y) * px * 1.5).rgb, vec3(6.));
  c /= 9.;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(.62, 1.5, l), 1.);
}
`,
      { t: { value: null }, px: { value: new THREE.Vector2() } },
    );
    this.blur = mk(
      `
uniform sampler2D t;
uniform vec2 d;
void main() {
  vec3 c = texture2D(t, vUv).rgb * .227;
  c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * .316;
  c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * .0703;
  gl_FragColor = vec4(c, 1.);
}
`,
      { t: { value: null }, d: { value: new THREE.Vector2() } },
    );
    this.u = {
      t: { value: null },
      z: { value: null },
      b1: { value: null },
      b2: { value: null },
      brush: shared.uBrush,
      px: { value: new THREE.Vector2() },
      near: { value: 0.1 },
      far: { value: 100 },
      focus: { value: 3 },
      dof: { value: 0 },
      bars: { value: 0 },
      hum: shared.uHum,
      time: shared.uTime,
      fade: { value: 0 },
      expo: { value: 1 },
      warm: { value: 0 },
      asp: { value: 1 },
      wob: { value: 1 },
      sat: { value: 1 },
    };
    this.final = mk(
      /* glsl */ `
uniform sampler2D t, b1, b2, brush;
uniform highp sampler2D z;
uniform vec2 px;
uniform float near, far, focus, dof, bars, hum, time, fade, expo, warm, asp, wob, sat;
float lin(vec2 u) {
  float d = texture2D(z, u).r;
  return near * far / (far - d * (far - near));
}
float coc(float d) {
  return clamp((d - focus) / d * dof * (d > focus ? 1. : 1.5), -1., 1.);
}
vec3 film(vec3 x) {
  x *= 1.02;
  return clamp((x * (2.35 * x + .10)) / (x * (2.20 * x + .62) + .16), 0., 1.);
}
void main() {
  vec2 uv = vUv;
  vec2 q = vUv - .5;
  vec3 br = texture2D(brush, vUv * vec2(asp, 1.) * 2.6).rgb;
  uv += (vec2(br.g, texture2D(brush, vUv.yx * vec2(1., asp) * 2.6 + .5).g) - .5) * px * 1.25 * wob;
  if (hum > 0.) {
    float r = length(q * vec2(asp, 1.));
    float w = sin(r * 46. - time * 5.) * exp(-r * 2.4);
    uv += normalize(q + 1e-4) * w * .0045 * hum;
  }
  vec3 c;
  if (dof > .001) {
    float d0 = lin(uv), c0 = coc(d0);
    vec3 s = texture2D(t, uv).rgb;
    float W = 1.;
    vec3 A = s;
    float R = 11. * max(1., 1. / (px.y * 900.));
    for (int i = 0; i < 22; i++) {
      float k = (float(i) + .5) / 22., a = float(i) * 2.39996 + br.r * 2.2;
      vec2 o = vec2(cos(a), sin(a)) * sqrt(k) * R;
      vec2 u = uv + o * px;
      float di = lin(u), ci = abs(coc(di));
      float w = di > d0 - .12 ? min(ci, abs(c0) + .0) : ci;
      w = smoothstep(sqrt(k) - .18, sqrt(k) + .12, w * 1.05);
      vec3 e = texture2D(t, u).rgb;
      A += min(e, vec3(5.)) * w;
      W += w;
    }
    c = A / W;
  } else
    c = texture2D(t, uv).rgb;
  if (hum > 0.) {
    float r = length(q);
    c.r = mix(c.r, texture2D(t, uv + q * r * .010).r, hum);
    c.b = mix(c.b, texture2D(t, uv - q * r * .010).b, hum);
  }
  vec3 g = texture2D(b1, vUv).rgb * .55 + texture2D(b2, vUv).rgb * .75;
  c += g * (.34 + .25 * hum);
  c *= expo;
  c = film(c);
  float l = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(l), c, sat * 1.06);
  c += mix(vec3(-.012, .000, .030), vec3(.030, .012, -.026), smoothstep(.05, .75, l)) * (1. - hum) *
       (.75 + warm);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  c *= 1. - .30 * smoothstep(.35, .95, length(q * vec2(1.05, 1.))) * (1. - .25 * warm);
  c += (br.r - .5) * .030 + (br.g - .5) * .016;
  float bar = step(bars * .115, vUv.y) * step(vUv.y, 1. - bars * .115);
  c *= bar;
  c *= 1. - fade;
  gl_FragColor = vec4(c, 1.);
}
`,
      this.u,
    );
  }
  size(w, h) {
    this.w = w;
    this.h = h;
    this.main.setSize(w, h);
    const q = (k) => [Math.max(2, (w / k) | 0), Math.max(2, (h / k) | 0)];
    this.a.setSize(...q(4));
    this.b.setSize(...q(4));
    this.c.setSize(...q(12));
    this.d.setSize(...q(12));
    this.u.px.value.set(1 / w, 1 / h);
    this.u.asp.value = w / h;
  }
  pass(m, target) {
    this.quad.material = m;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  render(scene, camera) {
    const r = this.r,
      U = this.u;
    U.near.value = camera.near;
    U.far.value = camera.far;
    r.setRenderTarget(this.main);
    r.clear();
    r.render(scene, camera);
    this.bright.uniforms.t.value = this.main.texture;
    this.bright.uniforms.px.value.set(1 / this.w, 1 / this.h);
    this.pass(this.bright, this.a);
    const bl = (s, d, x, y) => {
      this.blur.uniforms.t.value = s.texture;
      this.blur.uniforms.d.value.set(x / s.width, y / s.height);
      this.pass(this.blur, d);
    };
    bl(this.a, this.b, 1, 0);
    bl(this.b, this.a, 0, 1);
    bl(this.a, this.c, 1, 0);
    bl(this.c, this.d, 0, 1);
    bl(this.d, this.c, 1.6, 0);
    bl(this.c, this.d, 0, 1.6);
    U.t.value = this.main.texture;
    U.z.value = this.main.depthTexture;
    U.b1.value = this.a.texture;
    U.b2.value = this.d.texture;
    this.pass(this.final, null);
  }
}
