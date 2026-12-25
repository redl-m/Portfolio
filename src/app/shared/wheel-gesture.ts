// Tuning of the wheel gesture detection (desktop snap scrolling)
const GESTURE_GAP_MS = 300;   // a pause this long between wheel events ends a gesture
const REVERSAL_EVENTS = 3;    // consecutive events against a gesture that make a deliberate reversal
const RECENT_EVENTS = 8;      // speed of the most recent events ...
const HISTORY_MS = 500;       // ... compared with the average speed over this period
const DECAY_RATIO = 0.95;     // recent speed below this share of the average counts as inertia
const MIN_INTERVAL_MS = 8;    // lower bound for the time between events (they may share a timestamp)

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

interface Sample {
  time: number;
  speed: number;
}

/**
 * Turns the stream of wheel events into scroll intents for the desktop snap scrolling.
 *
 * A mouse wheel sends one event per notch, but a trackpad sends a continuous stream while the fingers move
 * and while the scroll keeps coasting afterwards (inertia), often for longer than a snap takes. That stream
 * also contains sideways events (deltaY of 0) and small movements against the swipe, e.g. when the fingers
 * lift off. Only the start of a gesture, a deliberate reversal and renewed (non-decaying) input are intents.
 */
export class WheelGesture {
  private direction = 0;
  private lastTime = -Infinity;
  private lastVerticalTime = 0;
  private reversals = 0;
  private samples: Sample[] = [];

  /**
   * Feeds a wheel event into the gesture detection. Pass in every wheel event, including those that
   * arrive while a snap is running, so that the inertia of a swipe is recognized as such afterwards.
   * @param event The wheel event to read.
   * @returns The direction to scroll to (-1: upwards, 1: downwards) or 0 if the event carries no new intent.
   */
  read(event: WheelEvent): -1 | 0 | 1 {
    const time = event.timeStamp;
    if (time - this.lastTime > GESTURE_GAP_MS) {
      this.direction = 0;
    }
    this.lastTime = time;

    // Mostly sideways movement (including a deltaY of 0) carries no vertical intent
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return 0;
    const direction = event.deltaY > 0 ? 1 : -1;

    if (direction !== this.direction) {
      // A short blip against the running gesture is jitter, not a change of direction
      if (this.direction !== 0 && ++this.reversals < REVERSAL_EVENTS) return 0;

      this.direction = direction;
      this.reversals = 0;
      this.samples = [];
      this.lastVerticalTime = time;
      return direction;
    }

    this.reversals = 0;
    const speed = Math.abs(event.deltaY) / Math.max(time - this.lastVerticalTime, MIN_INTERVAL_MS);
    this.lastVerticalTime = time;
    this.samples = this.samples.filter(sample => time - sample.time < HISTORY_MS);
    this.samples.push({ time, speed });

    // Inertia slows down steadily, whereas further wheel notches or a new swipe keep up the pace.
    // The history is limited in time, so a mouse wheel that keeps turning at a slower pace counts again quickly.
    const speeds = this.samples.map(sample => sample.speed);
    const decaying = average(speeds.slice(-RECENT_EVENTS)) < average(speeds) * DECAY_RATIO;
    return decaying ? 0 : direction;
  }
}
