import { WheelGesture } from './wheel-gesture';

describe('WheelGesture', () => {
  const FRAME_MS = 16;
  let gesture: WheelGesture;

  /** Creates a wheel event that happened at the given time (ms). */
  const wheel = (time: number, deltaY: number, deltaX = 0): WheelEvent => {
    const event = new WheelEvent('wheel', { deltaX, deltaY });
    Object.defineProperty(event, 'timeStamp', { value: time });
    return event;
  };

  /** Creates one event per frame from vertical deltas or [deltaY, deltaX] pairs. */
  const stream = (deltas: (number | [number, number])[], start = 0, interval = FRAME_MS): WheelEvent[] =>
    deltas.map((delta, i) => Array.isArray(delta)
      ? wheel(start + i * interval, delta[0], delta[1])
      : wheel(start + i * interval, delta));

  /** Vertical deltas of a trackpad swipe: the fingers speed up, then the scroll coasts for almost two seconds. */
  const swipe = (sign: 1 | -1): number[] => {
    const deltas = [2, 5, 9, 14, 20, 26, 30, 28];
    for (let v = 26; v > 0.3; v *= 0.96) deltas.push(v);
    return deltas.map(delta => sign * delta);
  };

  /** Mouse wheel notches, each followed by the given interval (ms). */
  const notches = (intervals: number[]): WheelEvent[] => {
    let time = 0;
    return intervals.map(interval => {
      const event = wheel(time, 100);
      time += interval;
      return event;
    });
  };

  const readAll = (events: WheelEvent[]) => events.map(event => gesture.read(event));

  beforeEach(() => {
    gesture = new WheelGesture();
  });

  it('should read the first event of a gesture as an intent in its direction', () => {
    expect(gesture.read(wheel(0, 100))).toBe(1);
    expect(new WheelGesture().read(wheel(0, -100))).toBe(-1);
  });

  it('should not read sideways movement as scrolling up', () => {
    expect(gesture.read(wheel(0, 0, 4))).toBe(0);
    expect(gesture.read(wheel(FRAME_MS, 0))).toBe(0);
    expect(gesture.read(wheel(2 * FRAME_MS, 2, 5))).toBe(0);
  });

  it('should never reverse during a swipe that contains sideways events and a reverse blip', () => {
    const deltas: (number | [number, number])[] = swipe(1);
    deltas.splice(3, 0, [0, 3]);
    deltas.splice(9, 0, -2);
    deltas.splice(30, 0, [0, 1]);

    const intents = readAll(stream(deltas));

    expect(intents[0]).toBe(1);
    expect(intents).not.toContain(-1);
  });

  it('should ignore the inertia of a swipe once the scroll coasts', () => {
    const events = stream(swipe(1));
    const intents = readAll(events);

    const coasting = intents.filter((_, i) => events[i].timeStamp >= 600);
    expect(events[events.length - 1].timeStamp).toBeGreaterThan(1500);
    expect(coasting.every(intent => intent === 0)).toBeTrue();
  });

  it('should keep reading further mouse wheel notches as intents', () => {
    const intents = readAll(stream(new Array(40).fill(100), 0, 50));
    expect(intents.every(intent => intent === 1)).toBeTrue();
  });

  it('should keep reading notches as intents when the mouse wheel slows down', () => {
    const intents = readAll(notches([...new Array(20).fill(100), ...new Array(20).fill(200)]));
    expect(intents.every(intent => intent === 1)).toBeTrue();
  });

  it('should keep reading notches as intents at an irregular pace', () => {
    const intents = readAll(notches(Array.from({ length: 40 }, (_, i) => [40, 120, 60, 100][i % 4])));
    expect(intents.every(intent => intent === 1)).toBeTrue();
  });

  it('should recognize a sustained reversal as a new gesture', () => {
    const intents = readAll(stream([...swipe(1).slice(0, 20), ...swipe(-1)]));
    expect(intents.slice(20, 23)).toEqual([0, 0, -1]);
  });

  it('should start a new gesture after a pause', () => {
    const events = stream(swipe(1));
    readAll(events);
    const end = events[events.length - 1].timeStamp;

    expect(gesture.read(wheel(end + 400, 3))).toBe(1);
  });

  it('should pick up a new swipe while the previous one is still coasting', () => {
    // Touching the trackpad again stops the inertia, the new swipe follows without a pause
    const coasting = stream(swipe(1)).filter(event => event.timeStamp <= 1200);
    const next = stream(swipe(1), 1200 + FRAME_MS);

    expect(readAll(coasting).slice(-10).every(intent => intent === 0)).toBeTrue();
    expect(readAll(next).slice(0, 6)).toContain(1);
  });
});
