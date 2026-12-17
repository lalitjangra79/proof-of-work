import {
  Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace,
  TextureLoader, Vector2, WebGLRenderer, type Texture,
} from "three";

export type SceneFrame = { from: number; to: number; mix: number; time: number };

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec2 uFromFit;
uniform vec2 uToFit;
uniform vec2 uPan;
uniform vec2 uFocus;
uniform float uMix;
uniform float uMode;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), s.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), s.x), s.y);
}

vec2 cameraUv(vec2 uv, vec2 fit, float focus, float pan, float depth) {
  float zoom = 1.05 + depth * .045;
  vec2 center = vec2(fit.x * .5 + (1.0 - fit.x) * focus, .5);
  return center + ((uv - .5) / zoom + vec2(pan * .027, pan * -.017)) * fit;
}

vec3 blendScenes() {
  float p = uMix;
  float motion = sin(p * 3.14159265359);
  vec2 uv = vUv;
  vec2 center = vec2(.58, .57);
  float drift = noise(uv * vec2(6.6, 4.7) + vec2(p * 1.7, -p * .65));
  float signal = uv.x + uv.y * .26 + .17 * (drift - .5);
  vec2 direction = vec2(-.78, .36);

  if (uMode > .5 && uMode < 1.5) {
    vec2 offset = uv - center;
    signal = length(offset * vec2(1.15, 1.0)) + (drift - .5) * .2;
    direction = normalize(offset + vec2(.001)) * .88;
  } else if (uMode > 1.5) {
    signal = 1.0 - uv.y + .2 * sin(uv.x * 5.7 - p * 1.8) + (drift - .5) * .13;
    direction = vec2(.58, -.82);
  }

  float edge = mix(-.28, 1.55, p);
  float entering = 1.0 - smoothstep(edge - .033, edge + .033, signal);
  float shear = exp(-abs(signal - edge) * 9.0) * motion;
  vec2 distortion = direction * shear * (.026 + drift * .072);
  vec2 outgoing = cameraUv(uv + distortion, uFromFit, uFocus.x, uPan.x, motion);
  vec2 incoming = cameraUv(uv - distortion * .84, uToFit, uFocus.y, uPan.y, motion);

  vec3 a = texture2D(uFrom, outgoing).rgb;
  vec3 b = texture2D(uTo, incoming).rgb;
  vec3 color = mix(a, b, entering);
  color += vec3(.13, .28, .23) * shear * (.08 + drift * .095);
  return color;
}

void main() {
  vec3 color;
  if (uMix == 0.0) {
    color = texture2D(uFrom, cameraUv(vUv, uFromFit, uFocus.x, uPan.x, 0.0)).rgb;
  } else {
    color = blendScenes();
  }
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

export async function createShowcaseCanvas(stage: HTMLElement, images: HTMLImageElement[]) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance",
  });
  if (!context) return;
  canvas.className = "showcase-canvas";
  canvas.setAttribute("aria-hidden", "true");

  const renderer = new WebGLRenderer({ canvas, context });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new PlaneGeometry(2, 2);
  const textures: Texture[] = [];
  const loader = new TextureLoader();
  const arrivals = await Promise.allSettled(images.map(async image => {
    const texture = await loader.loadAsync(image.currentSrc || image.src);
    texture.colorSpace = SRGBColorSpace;
    textures.push(texture);
    return texture;
  }));

  if (arrivals.some(entry => entry.status === "rejected") || context.isContextLost()) {
    textures.forEach(texture => texture.dispose());
    geometry.dispose();
    renderer.dispose();
    return;
  }
  const sources = arrivals.flatMap(entry => entry.status === "fulfilled" ? [entry.value] : []);
  const ratios = sources.map(({ image }) => {
    const source = image as HTMLImageElement;
    return source.naturalWidth / source.naturalHeight;
  });
  const positions = images.map(image => parseFloat(getComputedStyle(image).objectPosition) / 100 || .5);
  const uniforms = {
    uFrom: { value: sources[0] }, uTo: { value: sources[0] },
    uFromFit: { value: new Vector2() }, uToFit: { value: new Vector2() },
    uPan: { value: new Vector2() }, uFocus: { value: new Vector2() },
    uMix: { value: 0 }, uMode: { value: 0 },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  scene.add(quad);
  stage.append(canvas);

  let aspect = 1;
  let lost = false;
  let latest: SceneFrame | undefined;
  const lose = () => {
    lost = true;
    stage.removeAttribute("data-showcase-webgl");
  };
  canvas.addEventListener("webglcontextlost", lose);
  const fit = (sourceAspect: number, target: Vector2) => {
    target.set(Math.min(1, aspect / sourceAspect), Math.min(1, sourceAspect / aspect));
  };
  const draw = (frame: SceneFrame) => {
    latest = frame;
    if (lost) return;
    uniforms.uFrom.value = sources[frame.from];
    uniforms.uTo.value = sources[frame.to];
    fit(ratios[frame.from], uniforms.uFromFit.value);
    fit(ratios[frame.to], uniforms.uToFit.value);
    uniforms.uPan.value.set(frame.time - frame.from, frame.time - frame.to);
    uniforms.uFocus.value.set(positions[frame.from], positions[frame.to]);
    uniforms.uMix.value = frame.mix;
    uniforms.uMode.value = frame.to - 1;
    renderer.render(scene, camera);
    if (!stage.hasAttribute("data-showcase-webgl")) stage.setAttribute("data-showcase-webgl", "");
  };

  const resize = () => {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    aspect = width / height;
    const budget = width <= 760 ? 480_000 : 1_600_000;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.35, Math.sqrt(budget / (width * height))));
    renderer.setSize(width, height, false);
    if (latest) draw(latest);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();

  return {
    draw,
    dispose() {
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lose);
      stage.removeAttribute("data-showcase-webgl");
      canvas.remove();
      geometry.dispose();
      material.dispose();
      sources.forEach(texture => texture.dispose());
      renderer.dispose();
    },
  };
}
