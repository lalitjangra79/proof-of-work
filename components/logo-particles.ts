import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import {
  BufferAttribute, BufferGeometry, Color, PerspectiveCamera, Points, Scene,
  ShaderMaterial, SRGBColorSpace, Vector2, WebGLRenderer,
} from "three";

const vertexShader = /* glsl */ `
  attribute vec3 aDrift;
  attribute vec3 aLogoColor;
  attribute vec2 aSample;
  uniform float uProgress;
  uniform float uPageProgress;
  uniform float uArrival;
  uniform float uTime;
  uniform float uLogoSize;
  uniform float uLogoDot;
  uniform float uPixelRatio;
  uniform float uCameraZ;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uPointerRadius;
  uniform vec2 uViewportHalf;
  varying vec3 vColor;
  varying float vOpacity;
  varying float vLoose;

  // Each axis depends on the other two, making an open, divergence-free flow.
  vec3 wind(vec3 p, float time) {
    vec3 broad = sin(p.yzx * vec3(2.6, 1.8, 2.3) + p.zxy * vec3(1.7, -2.9, 2.1) + time * vec3(0.71, -0.59, 0.45));
    vec3 eddies = sin(p.zxy * vec3(5.3, -4.2, 5.7) - p.yzx * 3.4 + time * vec3(-0.45, 0.78, 0.63));
    return broad * 0.71 + eddies * 0.29;
  }

  void main() {
    float seed = aSample.x;
    float edge = smoothstep(-0.33, 0.33, position.x + position.y * 0.27);
    float release = mix(0.018, 0.43, edge) + seed * 0.13;
    float loose = smoothstep(release, mix(0.69, 0.985, edge) + seed * 0.015, uProgress);
    float gather = uArrival * (1.0 - loose);
    vec3 base = position * uLogoSize;
    vec3 fine = wind(vec3(position.xy * 15.0, seed * 3.2), uTime);
    vec3 current = wind(aDrift * 2.4 + vec3(uPageProgress * 2.8, -uPageProgress * 2.0, position.y), uTime + seed * 1.15);
    vec3 local = base + fine * min(1.12, uLogoSize * 0.0026)
      + (aDrift * vec3(0.78, 0.66, 0.75) + current * 0.39) * uLogoSize * 0.43 * gather;

    float depth = smoothstep(-0.75, 0.85, aDrift.z + current.z * 0.3);
    float spark = smoothstep(0.78, 0.99, seed) * (0.68 + 0.32 * sin(uTime * 1.6 + seed * 49.0));
    vec3 lit = mix(aLogoColor * 0.76, vec3(0.49, 1.0, 0.82), depth * 0.43 + spark * 0.44);
    // The detached points recede into the artwork behind the page content.
    vColor = mix(aLogoColor, lit, loose);
    vOpacity = mix(aSample.y, 0.32 + depth * 0.39 + spark * 0.23, loose) * (1.0 - gather * 0.48);
    vLoose = max(loose, gather * 0.82);
    vec4 logoEye = modelViewMatrix * vec4(local, 1.0);
    vec2 field = uViewportHalf * (aDrift.xy + current.xy * (0.13 + seed * 0.09));
    float fieldDepth = uCameraZ - min(uViewportHalf.x, uViewportHalf.y) * (aDrift.z * 0.54 + current.z * 0.19);
    // Compensate for perspective so near and far particles both fill the viewport.
    vec4 fieldEye = vec4(field * (fieldDepth / uCameraZ), -fieldDepth, 1.0);
    vec4 eye = mix(logoEye, fieldEye, loose);
    float perspective = uCameraZ / max(1.0, -eye.z);
    if (uPointerStrength > 0.001) {
      vec2 delta = eye.xy * perspective - uPointer;
      float distance = length(delta);
      float force = 1.0 - smoothstep(0.0, uPointerRadius, distance);
      eye.xy += delta / max(5.0, distance) * force * force * uPointerStrength
        * (22.0 + loose * 19.0) / perspective;
    }
    vec2 remaining = uViewportHalf - abs(eye.xy * perspective);
    vOpacity *= mix(1.0, smoothstep(0.0, 16.0, min(remaining.x, remaining.y)), vLoose);
    float dustDot = (1.65 + depth * 1.22 + spark * 0.65) * (0.72 + seed * 0.53);
    gl_PointSize = mix(uLogoDot, dustDot, vLoose) * uPixelRatio * perspective;
    gl_Position = projectionMatrix * eye;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vOpacity;
  varying float vLoose;

  void main() {
    float radius = length(gl_PointCoord - vec2(0.5));
    float logo = 1.0 - smoothstep(0.31, 0.5, radius);
    float core = 1.0 - smoothstep(0.13, 0.38, radius);
    float glow = (1.0 - smoothstep(0.19, 0.5, radius)) * 0.34;
    float coverage = mix(logo, max(core, glow), vLoose);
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
  const driftVectors = new Float32Array(count * 3);
  const logoColors = new Float32Array(count * 3);
  const samples = new Float32Array(count * 2);
  const color = new Color();
  const span = Math.max(width, height);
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

    // Sample past the edges so the field stays populated as the current moves.
    driftVectors[i * 3] = noise(i + 2 * count) * 2.16 - 1.08;
    driftVectors[i * 3 + 1] = noise(i + 3 * count) * 2.16 - 1.08;
    driftVectors[i * 3 + 2] = noise(i + 4 * count) * 1.65 - 0.82;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(logoPositions, 3));
  geometry.setAttribute("aDrift", new BufferAttribute(driftVectors, 3));
  geometry.setAttribute("aLogoColor", new BufferAttribute(logoColors, 3));
  geometry.setAttribute("aSample", new BufferAttribute(samples, 2));
  return { geometry, span };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function mountLogoParticles(page: HTMLElement, logo: HTMLImageElement, count: number, pinStart: () => string) {
  const hero = page.querySelector<HTMLElement>(".scroll-hero");
  if (!hero) return;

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
    uProgress: { value: 0 },
    uPageProgress: { value: 0 },
    uArrival: { value: 0 },
    uTime: { value: 0 },
    uLogoSize: { value: 1 },
    uLogoDot: { value: 1 },
    uPixelRatio: { value: 1 },
    uCameraZ: { value: 1 },
    uPointer: { value: new Vector2() },
    uPointerStrength: { value: 0 },
    uPointerRadius: { value: 100 },
    uViewportHalf: { value: new Vector2() },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
  const points = new Points(geometry, material);
  // The shader expands the normalized geometry to viewport dimensions.
  points.frustumCulled = false;
  scene.add(points);

  const mobile = count < 5000;
  const animateArrival = scrollY < 24;
  const fallbackVisible = Number(getComputedStyle(logo).opacity) > 0.12;
  const pointer = new Vector2();
  let width = 1;
  let height = 1;
  let frame = 0;
  let lastTime: number | undefined;
  let pointerTime = -Infinity;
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
      uniforms.uViewportHalf.value.set(width / 2, height / 2);
    }

    const box = logo.getBoundingClientRect();
    const size = Math.min(box.width, box.height);
    uniforms.uLogoSize.value = size;
    uniforms.uLogoDot.value = (size / span) * (mobile ? 1.38 : 1.03);
    uniforms.uPointerRadius.value = Math.min(125, Math.max(74, size * 0.24));
    points.position.set(box.left + box.width / 2 - width / 2, height / 2 - box.top - scrollY - box.height / 2, 0);
  }

  function render(milliseconds: number) {
    const elapsed = lastTime === undefined ? 0 : Math.min(0.05, (milliseconds - lastTime) / 1000);
    uniforms.uTime.value += elapsed;
    if (animateArrival) {
      const time = uniforms.uTime.value;
      // If the fallback painted first, match its contour before loosening the particles.
      const lift = fallbackVisible ? 0.46 * Math.pow(Math.min(1, time / 0.32), 2) : 1;
      uniforms.uArrival.value = lift * Math.pow(Math.max(0, 1 - time / 1.48), 2);
    }
    uniforms.uPointer.value.lerp(pointer, 1 - Math.exp(-elapsed * 20));
    const pointerTarget = milliseconds - pointerTime < 720 ? 1 : 0;
    uniforms.uPointerStrength.value = mix(uniforms.uPointerStrength.value, pointerTarget, 1 - Math.exp(-elapsed * 9));
    lastTime = milliseconds;
    renderer.render(scene, camera);
    if (!canvas.hasAttribute("data-ready")) canvas.setAttribute("data-ready", "");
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
  const clearPointer = () => { pointerTime = -Infinity; };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    pointer.set(event.clientX - width / 2, height / 2 - event.clientY);
    if (uniforms.uPointerStrength.value < 0.01) uniforms.uPointer.value.copy(pointer);
    pointerTime = performance.now();
  };
  const onPointerOut = (event: PointerEvent) => { if (!event.relatedTarget) clearPointer(); };

  const motion = gsap.context(() => {
    gsap.to(uniforms.uProgress, {
      value: 1, ease: "none",
      scrollTrigger: { trigger: hero, start: pinStart, end: "bottom 29%", scrub: 1 },
    });
    gsap.to(uniforms.uPageProgress, {
      value: 1, ease: "none",
      scrollTrigger: { start: 0, end: () => Math.max(1, ScrollTrigger.maxScroll(window)), scrub: 1 },
    });
  });

  ScrollTrigger.addEventListener("refresh", measure);
  ScrollTrigger.refresh();
  measure();
  window.addEventListener("resize", measure, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerout", onPointerOut, { passive: true });
  window.addEventListener("blur", clearPointer);
  document.addEventListener("visibilitychange", visibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  resume();

  return () => {
    stop();
    ScrollTrigger.removeEventListener("refresh", measure);
    window.removeEventListener("resize", measure);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerout", onPointerOut);
    window.removeEventListener("blur", clearPointer);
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
