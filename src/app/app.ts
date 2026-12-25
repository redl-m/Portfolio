import {AfterViewInit, Component, OnDestroy} from '@angular/core';
import {Navbar} from './shared/navbar/navbar';
import {Hero} from './sections/hero/hero';
import {About} from './sections/about/about';
import {Projects} from './sections/projects/projects';
import {Experience} from './sections/experience/experience';
import {LeafletModule} from '@bluehalo/ngx-leaflet';
import { ViewportService } from './services/viewport.service';
import { Subscription } from 'rxjs';
import {Research} from './sections/research/research';
import {WheelGesture} from './shared/wheel-gesture';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    Navbar, Hero, About, Projects, Experience,
    LeafletModule, Research
  ],
  templateUrl: './app.html',
  styleUrls: ['./app.scss', '../styles.scss']
})
export class App implements AfterViewInit, OnDestroy {
  private sections: HTMLElement[] = [];
  private isScrolling = false;
  private currentIndex = 0;
  private touchStartY: number | null = null;
  private lastScrollTime = 0;
  private readonly SCROLL_LOCK_MS = 900;
  private readonly wheelGesture = new WheelGesture();

  private viewportSub: Subscription | undefined;
  private observer: IntersectionObserver | undefined;

  constructor(private viewportService: ViewportService) {}


  /**
   * Initializes sections, sets up the intersection observer, and adds scroll listeners.
   */
  ngAfterViewInit(): void {
    this.sections = Array.from(document.querySelectorAll('.section')) as HTMLElement[];

    // Intersection observer for manual scrolls using navbar
    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        // If a section is at least 50% visible and we aren't currently JS-snapping
        if (entry.isIntersecting && !this.isScrolling) {
          const index = this.sections.indexOf(entry.target as HTMLElement);
          if (index !== -1) {
            this.currentIndex = index;
          }
        }
      });
    }, {
      root: null, // watches the browser viewport
      threshold: 0.5 // triggers when 50% of the section is visible
    });

    // Start observing all sections
    this.sections.forEach(section => this.observer?.observe(section));

    // Subscribe to viewport changes
    this.viewportSub = this.viewportService.isMobileView$.subscribe(isMobile => {
      if (isMobile) {
        this.removeScrollListeners();
      } else {
        this.addScrollListeners();
      }
    });
  }


  /**
   * Cleans up observers and listeners on component destruction.
   */
  ngOnDestroy(): void {
    this.removeScrollListeners();
    this.viewportSub?.unsubscribe();
    this.observer?.disconnect();
  }


  // Helper to remove listeners (Mobile cleanup)
  private removeScrollListeners(): void {
    window.removeEventListener('wheel', this.onScroll);
    window.removeEventListener('touchstart', this.onTouchStart);
    window.removeEventListener('touchmove', this.onTouchMove);
  }


  /**
   * Attaches event listeners to handle scroll interactions.
   */
  private addScrollListeners(): void {
    window.addEventListener('wheel', this.onScroll, { passive: false });
    if (!this.viewportService.isMobile) {
      window.addEventListener('touchstart', this.onTouchStart, { passive: false });
      window.addEventListener('touchmove', this.onTouchMove, { passive: false });
    }
  }


  /**
   * Handles touch actions on start.
   * @param event The touch event to handle.
   */
  private onTouchStart = (event: TouchEvent) => {
    this.touchStartY = null;
    const target = event.target instanceof Element ? event.target : null;
    if (event.touches.length !== 1 || target?.closest('#map-container')) return;

    // avoid attempting to cancel if not cancelable
    if (this.isScrolling || (Date.now() - this.lastScrollTime) < this.SCROLL_LOCK_MS) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    this.touchStartY = event.touches[0].clientY;
  };


  /**
   * Handles touch actions while moving.
   * @param event The touch event to handle.
   */
  private onTouchMove = (event: TouchEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.touches.length !== 1 || target?.closest('#map-container')) return;

    if (this.isScrolling || (Date.now() - this.lastScrollTime) < this.SCROLL_LOCK_MS) {
      if (event.cancelable) event.preventDefault();
      return;
    }

    if (this.touchStartY === null) return;
    const touchEndY = event.touches[0].clientY;
    const swipeDistance = this.touchStartY - touchEndY;
    const swipeThreshold = 50;

    if (this.canScrollSection(target, swipeDistance)) {
      // Let the browser finish this pan even if it reaches the section's edge.
      this.touchStartY = null;
      return;
    }

    if (Math.abs(swipeDistance) > swipeThreshold) {
      if (event.cancelable) event.preventDefault();
      const direction = swipeDistance > 0 ? 1 : -1;
      this.scrollToSection(direction);
      this.touchStartY = touchEndY; // avoid repeated triggers from same gesture
    }
  };


  private canScrollSection(target: Element | null, deltaY: number): boolean {
    const section = target?.closest('.section');
    if (!section) return false;

    const remaining = section.scrollHeight - section.clientHeight - section.scrollTop;
    return (deltaY > 0 && remaining > 1) || (deltaY < 0 && section.scrollTop > 1);
  }


  /**
   * Logic for scrolling to a section.
   * @param direction The direction to scroll to: -1: upwards, 1: downwards
   * @private
   */
  private scrollToSection(direction: number) {
    if (this.isScrolling) return;

    const targetIndex = this.currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= this.sections.length) return;

    this.isScrolling = true;
    this.currentIndex = targetIndex;

    // lock timestamp so subsequent events are ignored for SCROLL_LOCK_MS
    this.lastScrollTime = Date.now();

    this.sections[this.currentIndex].scrollIntoView({behavior: 'smooth'});

    setTimeout(() => {
      this.isScrolling = false;
      // optionally reset timeout here
    }, this.SCROLL_LOCK_MS);
  }


  /**
   * Handles mouse wheel and trackpad scrolling.
   * @param event The wheel event to handle.
   */
  private onScroll = (event: WheelEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.ctrlKey || target?.closest('#map-container')) return;

    // Read every event, even while locked, so a trackpad's inertia and jitter are not mistaken for new input
    const direction = this.wheelGesture.read(event);

    if (!this.isScrolling && this.canScrollSection(target, event.deltaY)) return;

    event.preventDefault();

    // Ignore events without a new intent, as well as any input while we are already snapping (or locked)
    if (!direction || this.isScrolling || (Date.now() - this.lastScrollTime) < this.SCROLL_LOCK_MS) {
      return;
    }

    this.scrollToSection(direction);
  };
}
