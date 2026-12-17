export type ScrollDirection = -1 | 1;

const WHEEL_QUIET_MS = 160;
const WHEEL_INTENT_PX = 6;
const WHEEL_REVERSE_PX = 20;
const SWIPE_INTENT_PX = 14;
const ENTRY_PX = 48;

type Bounds = { start: number; end: number };
type Navigation = {
  bounds: () => Bounds;
  wheelDestination: (delta: number) => number;
  enter: (direction: ScrollDirection) => void;
  advance: (direction: ScrollDirection) => boolean;
  release: (direction: ScrollDirection, distance: number) => void;
  pan: (position: number) => void;
};

const directionOf = (value: number): ScrollDirection => value < 0 ? -1 : 1;

function inside(position: number, { start, end }: Bounds, direction: ScrollDirection) {
  return direction > 0 ? position >= start - ENTRY_PX && position < end : position > start && position <= end + ENTRY_PX;
}

function crosses(position: number, destination: number, { start, end }: Bounds, direction: ScrollDirection) {
  return direction > 0 ? position < start && destination >= start : position > end && destination <= end;
}

export function observeShowcaseGestures(stage: HTMLElement, navigation: Navigation) {
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  const intercept = (event: Event) => {
    event.preventDefault();
    // Lenis also listens for these events on window. A captured gesture belongs to the showcase.
    event.stopImmediatePropagation();
  };

  let wheel = {
    time: -Infinity, direction: 1 as ScrollDirection, origin: 0, distance: 0, reverse: 0,
    result: "pending" as "pending" | "captured" | "released",
  };
  window.addEventListener("wheel", event => {
    if (event.defaultPrevented || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    const direction = directionOf(delta);
    const fresh = event.timeStamp - wheel.time > WHEEL_QUIET_MS;
    if (!fresh) wheel.reverse = wheel.direction === direction ? 0 : wheel.reverse + Math.abs(delta);
    if (fresh || wheel.reverse >= WHEEL_REVERSE_PX) {
      wheel = { time: event.timeStamp, direction, origin: scrollY, distance: 0, reverse: 0, result: "pending" };
    }
    wheel.time = event.timeStamp;
    if (wheel.result === "captured") {
      intercept(event);
      return;
    }
    if (wheel.result === "released" || wheel.direction !== direction) return;
    wheel.distance += Math.abs(delta);

    const bounds = navigation.bounds();
    const isInside = inside(scrollY, bounds, direction);
    if (!isInside && !crosses(scrollY, navigation.wheelDestination(delta), bounds, direction)) return;
    if (wheel.distance < WHEEL_INTENT_PX) {
      intercept(event);
      return;
    }
    if (!isInside || !inside(wheel.origin, bounds, direction)) {
      navigation.enter(direction);
    } else if (!navigation.advance(direction)) {
      wheel.result = "released";
      navigation.release(direction, 0);
      return;
    }
    wheel.result = "captured";
    intercept(event);
  }, { ...options, passive: false });

  let swipe: {
    id: number; x: number; y: number; origin: number;
    phase: "pending" | "panning" | "captured" | "released";
    direction?: ScrollDirection;
  } | undefined;
  window.addEventListener("touchstart", event => {
    const touch = event.touches[0];
    swipe = event.touches.length === 1 && event.target instanceof Node && stage.contains(event.target)
      ? { id: touch.identifier, x: touch.clientX, y: touch.clientY, origin: scrollY, phase: "pending" }
      : undefined;
  }, { ...options, passive: true });
  window.addEventListener("touchmove", event => {
    const touch = event.touches[0];
    if (!swipe || event.touches.length !== 1 || touch.identifier !== swipe.id) return;
    const dy = swipe.y - touch.clientY;
    if (swipe.phase === "pending" && (Math.abs(dy) < SWIPE_INTENT_PX || Math.abs(touch.clientX - swipe.x) > Math.abs(dy))) return;
    intercept(event);
    if (swipe.phase === "captured") return;
    if (swipe.phase === "released" && swipe.direction) {
      navigation.release(swipe.direction, Math.max(0, swipe.direction * dy));
      return;
    }

    const direction = directionOf(dy);
    const bounds = navigation.bounds();
    if (swipe.phase === "pending" && inside(swipe.origin, bounds, direction)) {
      if (navigation.advance(direction)) swipe.phase = "captured";
      else {
        swipe.phase = "released";
        swipe.direction = direction;
        navigation.release(direction, Math.abs(dy));
      }
    } else if (crosses(swipe.origin, swipe.origin + dy, bounds, direction)) {
      swipe.phase = "captured";
      navigation.enter(direction);
    } else {
      swipe.phase = "panning";
      navigation.pan(swipe.origin + dy);
    }
  }, { ...options, passive: false });

  const resetSwipe = () => { swipe = undefined; };
  window.addEventListener("touchend", resetSwipe, options);
  window.addEventListener("touchcancel", resetSwipe, options);
  return () => listeners.abort();
}
