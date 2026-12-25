import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { CommonModule } from '@angular/common';

// Tuning of the mobile showcase carousel
const SIDE_SCALE = 0.86;      // size of the cards waiting behind the front card
const SIDE_BLUR_PX = 2.5;     // blur of the cards waiting behind the front card
const DRAG_SLOP_PX = 8;       // movement before a gesture counts as a horizontal swipe
const SWIPE_COMMIT = 0.18;    // share of a step after which a released swipe switches projects
const FLICK_VELOCITY = 0.35;  // px/ms – a quick flick switches projects regardless of distance
const ANIMATION_MS = 480;

/** Wraps a value into the range [-length / 2, length / 2). */
function wrapSigned(value: number, length: number): number {
  return ((((value + length / 2) % length) + length) % length) - length / 2;
}

function mod(value: number, length: number): number {
  return ((value % length) + length) % length;
}

interface Library {
  name: string;
  iconUrl: string;
  link: string;
}

interface Project {
  title: string;
  description: string;
  shortDescription: string;
  imageUrl: string;
  link: string;
  techStack: Library[];
}

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './projects.html',
  styleUrl: './projects.scss'
})

export class Projects implements AfterViewInit, OnDestroy {
  @ViewChild('stage') stage?: ElementRef<HTMLElement>;
  @ViewChildren('card') cards?: QueryList<ElementRef<HTMLElement>>;

  // Index of the project in front of the mobile showcase
  public currentIndex = 0;

  // Continuous showcase position in cards; whole numbers are resting positions
  private position = 0;
  private target = 0;
  private animationFrame = 0;
  private renderFrame = 0;

  // Geometry derived from the rendered stage
  private sideShift = 0;
  private passOffset = 0;
  private dragDistance = 1;

  // Swipe state
  private pointerId: number | null = null;
  private dragging = false;
  private startX = 0;
  private startY = 0;
  private startPosition = 0;
  private samples: { time: number; x: number }[] = [];
  private suppressClickUntil = 0;

  private resizeObserver?: ResizeObserver;
  private readonly listeners: (() => void)[] = [];

  constructor(private zone: NgZone) {}


  // --- Data ---
  projects = [

    {
      title: 'Emotion Detection',
      description: 'Emotion classification using PyTorch and attention estimation using OpenCV, also evaluating emotion and attention development over time, visualizing it using D3 and summarizing it using either a heuristic method, local LLM or remote LLM via an API.',
      shortDescription: 'Emotion classification using PyTorch and OpenCV, featuring D3 data visualization and LLM-powered summarization.',
      imageUrl: '/assets/projects/neural_net.jpeg',
      link: 'https://github.com/redl-m/Emotion-Detection',
      techStack: [
        { name: 'PyTorch', iconUrl: '/assets/icons/pytorch.svg', link: 'https://pytorch.org' },
        { name: 'D3.js', iconUrl: '/assets/icons/d3.svg', link: 'https://d3js.org' },
        { name: 'Dlib', iconUrl: '/assets/icons/dlib.svg', link: 'https://dlib.net' },
        { name: 'OpenCV', iconUrl: '/assets/icons/opencv.svg', link: 'https://opencv.org' },
        { name: 'transformers', iconUrl: '/assets/icons/huggingface.svg', link: 'https://huggingface.co' }
      ]
    },
    {
      title: 'AI-based candidate preselection',
      description: 'A system focussing on explainable AI for an AI-based candidate preselection program. The system was implemented and analyzed as part of my Bachelor\'s Thesis on XAI using FastAPI.',
      shortDescription: 'My Bachelor\'s Thesis project focusing on explainable AI for recruitment preselection.',
      imageUrl: '/assets/projects/wave_equalizer.jpeg',
      link: 'https://github.com/redl-m/TUW-BT',
      techStack: [
        { name: 'PyTorch', iconUrl: '/assets/icons/pytorch.svg', link: 'https://pytorch.org' },
        { name: 'transformers', iconUrl: '/assets/icons/huggingface.svg', link: 'https://huggingface.co' },
        { name: 'FastAPI', iconUrl: '/assets/icons/fastapi.svg', link: 'https://fastapi.tiangolo.com' },
        { name: 'Angular', iconUrl: '/assets/icons/angular.svg', link: 'https://angular.io' },
        { name: 'Pydantic', iconUrl: '/assets/icons/pydantic.svg', link: 'https://docs.pydantic.dev/latest' },
        { name: 'Matplotlib', iconUrl: '/assets/icons/matplotlib.svg', link: 'https://matplotlib.org' },
      ]
    },
    {
      title: 'Breast Cancer Detection',
      description: 'A TensorFlow-based breast cancer detection system that analyzes mammogram images.',
      shortDescription: 'A TensorFlow-based breast cancer detection system that analyzes mammogram images.',
      imageUrl: '/assets/projects/breast_cancer_detection.jpeg',
      link: 'https://github.com/redl-m/Breast-Cancer-Detection',
      techStack: [
        { name: 'TensorFlow', iconUrl: '/assets/icons/tensorflow.svg', link: 'https://www.tensorflow.org' },
        { name: 'Keras', iconUrl: '/assets/icons/keras.svg', link: 'https://keras.io' },
        { name: 'OpenCV', iconUrl: '/assets/icons/opencv.svg', link: 'https://opencv.org' },
        { name: 'Matplotlib', iconUrl: '/assets/icons/matplotlib.svg', link: 'https://matplotlib.org' },
      ]
    }
  ];

  ngAfterViewInit(): void {
    const stage = this.stage?.nativeElement;
    if (!stage) return;

    // Gestures and animation frames don't touch template state, so keep them out of change detection
    this.zone.runOutsideAngular(() => {
      this.listen(stage, 'pointerdown', e => this.onPointerDown(e as PointerEvent));
      this.listen(stage, 'pointermove', e => this.onPointerMove(e as PointerEvent));
      this.listen(stage, 'pointerup', e => this.onPointerUp(e as PointerEvent));
      this.listen(stage, 'pointercancel', e => this.onPointerCancel(e as PointerEvent));
      // Touch pointers start out captured by the touched child; only losing the stage's own capture ends a swipe
      this.listen(stage, 'lostpointercapture', e => e.target === stage && this.onPointerCancel(e as PointerEvent));
      this.listen(stage, 'click', e => this.onClickCapture(e), { capture: true });
      this.listen(stage, 'dragstart', e => e.preventDefault());

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.measure());
        this.resizeObserver.observe(stage);
      }
    });

    this.measure();
  }


  ngOnDestroy(): void {
    cancelAnimationFrame(this.animationFrame);
    cancelAnimationFrame(this.renderFrame);
    this.resizeObserver?.disconnect();
    this.listeners.forEach(remove => remove());
  }


  // --- Navigation Logic ---
  /**
   * Brings a project to the front of the mobile showcase, taking the shortest way round.
   * @param index The new project's index.
   */
  goToProject(index: number): void {
    const count = this.projects.length;
    if (!count) return;

    const next = mod(index, count);
    const delta = wrapSigned(next - mod(this.target, count), count);
    this.currentIndex = next;
    this.animateTo(this.target + delta);
  }


  /**
   * Switches to the next project in the carousel.
   */
  nextProject(): void {
    this.step(1);
  }


  /**
   * Switches to the previous project in the carousel.
   */
  prevProject(): void {
    this.step(-1);
  }


  /**
   * Tapping one of the cards behind the front card brings it to the front.
   */
  onCardClick(index: number, event: Event): void {
    if (index === this.currentIndex) return;
    event.preventDefault();
    this.goToProject(index);
  }


  private step(direction: 1 | -1): void {
    const count = this.projects.length;
    if (!count) return;

    const target = this.target + direction;
    this.currentIndex = mod(target, count);
    this.animateTo(target);
  }


  // --- Showcase rendering ---
  /**
   * Derives the stacking geometry from the current stage and card size.
   */
  private measure(): void {
    const stage = this.stage?.nativeElement;
    const card = this.cards?.first?.nativeElement;
    if (!stage || !card) return;

    const stageWidth = stage.clientWidth;
    const cardWidth = card.offsetWidth;
    if (!stageWidth || !cardWidth) return; // Hidden, e.g. in the desktop layout

    // How far the neighbouring cards peek out from behind the front card
    const edgeGap = stageWidth >= 700 ? 24 : 12;
    const peek = Math.min(Math.max(stageWidth / 2 - edgeGap - cardWidth / 2, 14), cardWidth * 0.45);
    this.sideShift = (cardWidth / 2) * (1 - SIDE_SCALE) + peek;

    // While two cards swap places they slide apart just enough to pass each other
    this.passOffset = Math.max(0, cardWidth * 0.48 - this.sideShift / 2);

    // Swipe distance per step, chosen so the front card starts out following the finger 1:1
    this.dragDistance = this.sideShift + Math.PI * this.passOffset;

    this.render();
  }


  /**
   * Positions every card relative to the current (possibly fractional) showcase position.
   */
  private render(): void {
    const cards = this.cards?.toArray();
    if (!cards?.length || !this.sideShift) return;

    const count = cards.length;
    const fadeStart = Math.min(1, count / 2 - 0.5);

    cards.forEach(({ nativeElement: card }, i) => {
      const offset = wrapSigned(i - this.position, count);
      const distance = Math.abs(offset);
      const depth = Math.min(distance, 1);
      const beyond = Math.max(distance - 1, 0);

      const x = offset * this.sideShift + (distance < 1 ? Math.sin(Math.PI * offset) * this.passOffset : 0);
      const scale = 1 - depth * (1 - SIDE_SCALE) - beyond * 0.1;
      const opacity = Math.min(1, Math.max(0, 1 - Math.max(distance - fadeStart, 0) * 2));

      card.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) scale(${scale.toFixed(4)})`;
      card.style.opacity = opacity < 1 ? opacity.toFixed(3) : '';
      card.style.visibility = opacity < 0.01 ? 'hidden' : '';
      card.style.zIndex = String(100 - Math.round(distance * 20));
      card.style.filter = depth > 0.001 ? `blur(${(depth * SIDE_BLUR_PX).toFixed(2)}px)` : '';
      card.style.setProperty('--depth', depth.toFixed(3));
    });
  }


  private scheduleRender(): void {
    if (this.renderFrame) return;
    this.renderFrame = requestAnimationFrame(() => {
      this.renderFrame = 0;
      this.render();
    });
  }


  /**
   * Eases the showcase towards a (whole-numbered) position.
   */
  private animateTo(target: number): void {
    this.target = target;
    cancelAnimationFrame(this.animationFrame);

    const from = this.position;
    const distance = Math.abs(target - from);
    if (distance < 0.001 || !this.sideShift || this.prefersReducedMotion()) {
      this.settle();
      return;
    }

    const duration = ANIMATION_MS * Math.min(1.4, Math.max(0.6, Math.sqrt(distance)));
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.position = from + (target - from) * (1 - Math.pow(1 - t, 3));
      this.render();
      if (t < 1) {
        this.animationFrame = requestAnimationFrame(tick);
      } else {
        this.settle();
      }
    };
    this.zone.runOutsideAngular(() => this.animationFrame = requestAnimationFrame(tick));
  }


  private settle(): void {
    this.animationFrame = 0;
    // The layout repeats every full round, so keep the numbers small
    this.target = mod(Math.round(this.target), this.projects.length || 1);
    this.position = this.target;
    this.render();
  }


  private prefersReducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }


  // --- Swipe Gesture Handlers ---
  private onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;

    if (this.dragging) {
      // The previous swipe never ended properly (e.g. released outside the window)
      this.endDrag();
      this.animateTo(this.target);
    }

    this.pointerId = event.pointerId;
    this.dragging = false;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.samples = [];
  }


  private onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;

    if (!this.dragging) {
      const dx = event.clientX - this.startX;
      const dy = event.clientY - this.startY;
      if (Math.abs(dx) < DRAG_SLOP_PX && Math.abs(dy) < DRAG_SLOP_PX) return;

      if (Math.abs(dy) > Math.abs(dx)) {
        // Vertical movement: leave it to page scrolling
        this.pointerId = null;
        return;
      }

      this.startDrag(event);
    }

    const progress = -(event.clientX - this.startX) / this.dragDistance;
    this.position = this.startPosition + Math.min(1, Math.max(-1, progress));
    this.track(event);
    this.scheduleRender();
  }


  private onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    if (!this.dragging) return;

    this.track(event);
    this.endDrag();
    this.suppressClickUntil = performance.now() + 400;

    const velocity = this.velocity();
    const moved = this.position - this.startPosition;
    let direction = 0;
    if (Math.abs(velocity) > FLICK_VELOCITY) {
      direction = velocity < 0 ? 1 : -1;
    } else if (Math.abs(moved) > SWIPE_COMMIT) {
      direction = Math.sign(moved);
    }

    // Swipes count from where the showcase was heading, so quick repeated swipes add up
    const target = this.target + direction;
    this.zone.run(() => this.currentIndex = mod(target, this.projects.length));
    this.animateTo(target);
  }


  private onPointerCancel(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    if (!this.dragging) return;

    this.endDrag();
    this.animateTo(this.target);
  }


  /**
   * Swallows the click that follows a swipe, so it doesn't open a link or select a card.
   */
  private onClickCapture(event: Event): void {
    if (performance.now() > this.suppressClickUntil) return;
    this.suppressClickUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  }


  private startDrag(event: PointerEvent): void {
    const stage = this.stage?.nativeElement;
    this.dragging = true;

    // Grab the cards wherever they are, even mid-animation
    cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.startPosition = this.position;
    this.startX = event.clientX;

    try {
      stage?.setPointerCapture(event.pointerId);
    } catch {
      // The pointer may already be gone (e.g. synthetic events)
    }
    stage?.classList.add('is-dragging');
  }


  private endDrag(): void {
    this.dragging = false;
    this.stage?.nativeElement.classList.remove('is-dragging');
  }


  private track(event: PointerEvent): void {
    this.samples.push({ time: event.timeStamp, x: event.clientX });
    if (this.samples.length > 8) this.samples.shift();
  }


  /**
   * Horizontal finger velocity (px/ms) over the last 100 ms of the swipe.
   */
  private velocity(): number {
    const last = this.samples[this.samples.length - 1];
    const first = this.samples.find(sample => last.time - sample.time <= 100);
    if (!last || !first || last.time <= first.time) return 0;
    return (last.x - first.x) / (last.time - first.time);
  }


  private listen(target: HTMLElement, type: string, handler: (event: Event) => void,
                 options?: AddEventListenerOptions): void {
    target.addEventListener(type, handler, options);
    this.listeners.push(() => target.removeEventListener(type, handler, options));
  }
}
