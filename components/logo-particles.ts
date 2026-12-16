import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import {
  BufferAttribute, BufferGeometry, Color, PerspectiveCamera, Points, Scene,
  ShaderMaterial, SRGBColorSpace, WebGLRenderer,
} from "three";

const vertexShader = /* glsl */ `
  attribute vec3 aSphere;
  attribute vec3 aLogoColor;
  attribute vec2 aSample;
  uniform float uProgress;
  uniform float uTime;
  uniform float uLogoSize;
  uniform float uBallRadius;
  uniform float uLogoDot;
  uniform float uPixelRatio;
  uniform float uCameraZ;
  varying vec3 vColor;
  varying float vOpacity;
  varying float vMorph;

  mat2 spin(float angle) {
    float c = cos(angle), s = sin(angle);
    return mat2(c, -s, s, c);
  }

  void main() {
    float seed = aSample.x;
    float morph = smoothstep(seed * 0.17, 0.84 + seed * 0.16, uProgress);
    vec3 normal = aSphere;
    normal.xz = spin(uTime * 0.38) * normal.xz;
    normal.yz = spin(0.3 + sin(uTime * 0.34) * 0.15) * normal.yz;
    normal.xy = spin(uTime * 0.09) * normal.xy;

    vec3 local = mix(position * uLogoSize, normal * uBallRadius, morph);
    float separation = sin(morph * 3.14159265) * uBallRadius;
    local.xy += normalize(position.xy + vec2(0.0001)) * separation * (0.14 + seed * 0.22);
    local.z += (seed - 0.5) * separation * 0.56;

    float front = smoothstep(-0.85, 0.85, normal.z);
    float light = max(0.0, dot(normal, normalize(vec3(-0.38, 0.63, 0.72))));
    float rim = pow(1.0 - abs(normal.z), 2.6);
    float gleam = front * 0.31 + light * 0.53 + rim * 0.18;
    vec3 ballColor = mix(vec3(0.018, 0.26, 0.24), vec3(0.52, 1.0, 0.87), gleam);
    vColor = mix(aLogoColor, ballColor, morph);
    vOpacity = mix(aSample.y, 0.27 + front * 0.48 + rim * 0.21, morph);
    vMorph = morph;

    vec4 eye = modelViewMatrix * vec4(local, 1.0);
    float ballDot = (2.1 + uBallRadius * 0.022) * (0.75 + seed * 0.5);
    gl_PointSize = mix(uLogoDot, ballDot, morph) * uPixelRatio * (uCameraZ / max(1.0, -eye.z));
    gl_Position = projectionMatrix * eye;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vOpacity;
  varying float vMorph;

  void main() {
    float radius = length(gl_PointCoord - vec2(0.5));
    float logo = 1.0 - smoothstep(0.32, 0.5, radius);
    float core = 1.0 - smoothstep(0.09, 0.29, radius);
    float glow = exp(-12.0 * radius * radius) * (1.0 - smoothstep(0.33, 0.5, radius));
    float coverage = mix(logo, max(core, glow * 0.46), vMorph);
    if (coverage < 0.008) discard;
    gl_FragColor = vec4(vColor, vOpacity * coverage);
    #include <colorspace_fragment>
  }
`;

function noise(index: number) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function sampleGeometry(logo: HTMLImageElement, count: number) {
  const source = document.createElement("canvas");
  const scale = Math.min(1, 256 / Math.max(logo.naturalWidth, logo.naturalHeight));
  source.width = Math.max(1, Math.round(logo.naturalWidth * scale));
  source.height = Math.max(1, Math.round(logo.naturalHeight * scale));
  const context = source.getContext("2d", { willReadFrequently: true });
  if (!context) return;
  const { width, height } = source;
  context.drawImage(logo, 0, 0, width, height);
  const rgba = context.getImageData(0, 0, width, height).data;
  const pixels: { index: number; weight: number }[] = [];
  let weight = 0;
  for (let index = 0; index < width * height; index++) {
    const alpha = rgba[index * 4 + 3];
    if (alpha < 24) continue;
    weight += alpha;
    pixels.push({ index, weight });
  }
  if (!pixels.length) return;

  const logoPositions = new Float32Array(count * 3);
  const spherePositions = new Float32Array(count * 3);
  const logoColors = new Float32Array(count * 3);
  const samples = new Float32Array(count * 2);
  const color = new Color();
  const span = Math.max(width, height);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const target = ((i + 0.5) / count) * weight;
    while (pixels[cursor].weight < target) cursor++;
    const pixel = pixels[cursor].index;
    const seed = noise(i);
    logoPositions[i * 3] = (pixel % width + 0.12 + seed * 0.76 - width / 2) / span;
    logoPositions[i * 3 + 1] = (height / 2 - Math.floor(pixel / width) - 0.12 - noise(i + count) * 0.76) / span;
    color.setRGB(rgba[pixel * 4] / 255, rgba[pixel * 4 + 1] / 255, rgba[pixel * 4 + 2] / 255, SRGBColorSpace);
    color.toArray(logoColors, i * 3);
    samples[i * 2] = seed;
    samples[i * 2 + 1] = rgba[pixel * 4 + 3] / 255;

    // A Fibonacci lattice gives the sphere even coverage, including its poles.
    const y = 1 - (2 * (i + 0.5)) / count;
    const slice = Math.sqrt(1 - y * y);
    spherePositions[i * 3] = Math.cos(i * goldenAngle) * slice;
    spherePositions[i * 3 + 1] = y;
    spherePositions[i * 3 + 2] = Math.sin(i * goldenAngle) * slice;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(logoPositions, 3));
  geometry.setAttribute("aSphere", new BufferAttribute(spherePositions, 3));
  geometry.setAttribute("aLogoColor", new BufferAttribute(logoColors, 3));
  geometry.setAttribute("aSample", new BufferAttribute(samples, 2));
  return { geometry, span };
}

type Waypoint = { scroll: number; x: number; y: number; radius: number };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function mountLogoParticles(page: HTMLElement, logo: HTMLImageElement, count: number, pinStart: () => string) {
  const hero = page.querySelector<HTMLElement>(".scroll-hero");
  const challenges = page.querySelector<HTMLElement>(".landing-challenges");
  const approach = page.querySelector<HTMLElement>(".landing-approach");
  const closing = page.querySelector<HTMLElement>(".landing-cta");
  if (!hero || !challenges || !approach || !closing) return;

  // Use the very same image element that the visitor sees in the hero.
  const sampled = sampleGeometry(logo, count);
  if (!sampled) return;
  const { geometry, span } = sampled;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
  } catch {
    geometry.dispose();
    return;
  }

  const canvas = renderer.domElement;
  canvas.className = "logo-morph-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 1, 5000);
  const uniforms = {
    uProgress: { value: 0 }, uTime: { value: 0 }, uLogoSize: { value: 1 },
    uBallRadius: { value: 1 }, uLogoDot: { value: 1 }, uPixelRatio: { value: 1 }, uCameraZ: { value: 1 },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
  const points = new Points(geometry, material);
  // The shader expands the normalized geometry to viewport dimensions.
  points.frustumCulled = false;
  scene.add(points);

  const mobile = count === 2500;
  const travel = { progress: 0 };
  let width = 1;
  let height = 1;
  let totalScroll = 1;
  let route: Waypoint[] = [];
  let frame = 0;
  let lastTime: number | undefined;
  let contextLost = false;

  function measure() {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return;
    const pixelRatio = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5);
    if (width !== nextWidth || height !== nextHeight || uniforms.uPixelRatio.value !== pixelRatio) {
      width = nextWidth;
      height = nextHeight;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.z = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
      camera.updateProjectionMatrix();
      uniforms.uCameraZ.value = camera.position.z;
      uniforms.uPixelRatio.value = pixelRatio;
    }

    const box = logo.getBoundingClientRect();
    const size = Math.min(box.width, box.height);
    uniforms.uLogoSize.value = size;
    uniforms.uLogoDot.value = (size / span) * (mobile ? 1.68 : 1.1);
    totalScroll = Math.max(1, ScrollTrigger.maxScroll(window));
    const top = (element: HTMLElement) => element.getBoundingClientRect().top + scrollY;
    const cardsTop = top(challenges!);
    const approachTop = top(approach!);
    const closingTop = top(closing!);
    const navHeight = top(hero!);
    const large = Math.min(width * (mobile ? 0.19 : 0.111), height * 0.19);
    const small = Math.min(width * (mobile ? 0.116 : 0.063), height * 0.117);
    const upperLane = navHeight + small + (mobile ? 15 : 12);
    const openingX = width * (mobile ? 0.78 : 0.81);
    const cardX = width * (mobile ? 0.84 : 0.87);
    const closingY = height * (mobile ? 0.29 : 0.4);
    route = [{ scroll: 0, x: box.left + box.width / 2, y: box.top + scrollY + box.height / 2, radius: large }];

    const add = (scroll: number, x: number, y: number, radius: number) => {
      const previous = route[route.length - 1].scroll;
      route.push({ scroll: Math.max(previous + 1, Math.min(totalScroll, scroll)), x, y, radius });
    };
    add(cardsTop - height * 0.35, openingX, height * 0.42, large);
    add(cardsTop + height * 0.12, cardX, upperLane, small);
    add(approachTop - height * 0.69, cardX, upperLane, small);
    add(approachTop - height * 0.07, width * 0.16, height * 0.71, small * 1.04);
    add(closingTop - height * 0.64, width * 0.16, height * 0.71, small * 1.04);
    add(closingTop - height * 0.14, width * 0.82, closingY, small * 1.17);
    add(totalScroll, width * 0.85, closingY, small * 1.17);
  }

  function render(milliseconds: number) {
    if (lastTime !== undefined) uniforms.uTime.value += Math.min(0.05, (milliseconds - lastTime) / 1000);
    lastTime = milliseconds;
    const scroll = totalScroll * travel.progress;
    const match = route.findIndex(point => point.scroll >= scroll);
    const next = match < 0 ? route.length - 1 : Math.max(1, match);
    const a = route[next - 1];
    const b = route[next];
    if (a && b) {
      const linear = gsap.utils.clamp(0, 1, (scroll - a.scroll) / (b.scroll - a.scroll));
      const smooth = linear * linear * (3 - 2 * linear);
      const float = Math.sin(uniforms.uTime.value * 1.38) * (mobile ? 5 : 9) * uniforms.uProgress.value;
      points.position.set(mix(a.x, b.x, smooth) - width / 2, height / 2 - mix(a.y, b.y, smooth) + float, 0);
      uniforms.uBallRadius.value = mix(a.radius, b.radius, smooth);
      renderer.render(scene, camera);
      if (!canvas.hasAttribute("data-ready")) canvas.setAttribute("data-ready", "");
    }
    frame = requestAnimationFrame(render);
  }

  const stop = () => { cancelAnimationFrame(frame); frame = 0; lastTime = undefined; };
  const resume = () => {
    if (!frame && !document.hidden && !contextLost) frame = requestAnimationFrame(render);
  };
  const visibility = () => { if (document.hidden) stop(); else resume(); };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    stop();
    canvas.removeAttribute("data-ready");
  };
  const onContextRestored = () => { contextLost = false; measure(); resume(); };

  const motion = gsap.context(() => {
    gsap.to(uniforms.uProgress, {
      value: 1, ease: "none",
      scrollTrigger: { trigger: hero, start: pinStart, end: "bottom 29%", scrub: 1 },
    });
    gsap.to(travel, {
      progress: 1, ease: "none",
      scrollTrigger: { start: 0, end: () => Math.max(1, ScrollTrigger.maxScroll(window)), scrub: 1 },
    });
  });

  ScrollTrigger.addEventListener("refresh", measure);
  ScrollTrigger.refresh();
  measure();
  window.addEventListener("resize", measure, { passive: true });
  document.addEventListener("visibilitychange", visibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  resume();

  return () => {
    stop();
    ScrollTrigger.removeEventListener("refresh", measure);
    window.removeEventListener("resize", measure);
    document.removeEventListener("visibilitychange", visibility);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    motion.revert();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
