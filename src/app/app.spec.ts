import { TestBed, fakeAsync, tick, ComponentFixture } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { App } from './app';
import { provideLottieOptions } from 'ngx-lottie';
import { of } from 'rxjs';
import { ViewportService } from './services/viewport.service';

describe('App Component', () => {
  let fixture: ComponentFixture<App>;
  let component: App;
  let componentAny: any; // To access private members for testing
  let mockSections: HTMLElement[];

  // Helper to create a mock TouchEvent
  const createTouchEvent = (...positions: number[]): TouchEvent => {
    const touches = positions.map((clientY, identifier) => new Touch({
      identifier, target: document.body, clientY
    }));

    const touchEvent = new TouchEvent('touchevent', {
      touches,
      changedTouches: touches,
      cancelable: true // Allows preventDefault() to be called without error
    });

    Object.defineProperty(touchEvent, 'target', {
      writable: false,
      value: document.body // The element that dispatched the event
    });

    return touchEvent;
  };

  beforeEach(async () => {
    // Create fake section elements, each with a spyable scrollIntoView method
    mockSections = ['hero', 'about', 'projects'].map(id => {
      const el = document.createElement('div');
      el.classList.add('section');
      el.id = id;
      spyOn(el, 'scrollIntoView'); // Spy on the method for each element
      return el;
    });

    // Spy on document.querySelectorAll to return our mock sections
    spyOn(document, 'querySelectorAll').and.returnValue(mockSections as any);

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: ViewportService, useValue: { isMobile: false, isMobileView$: of(false) } },
        // This provider is ESSENTIAL to fix the "No provider for InjectionToken LottieOptions!" error.
        provideLottieOptions({
          player: () => import('lottie-web'),
        }),
        provideNoopAnimations(),
      ],
      // Use NO_ERRORS_SCHEMA to avoid having to declare all child components (Navbar, etc.)
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    componentAny = component; // Assign for private access

    // Manually trigger ngAfterViewInit to have full control over the test setup.
    // In a real scenario with fixture.detectChanges(), this would be called automatically.
    component.ngAfterViewInit();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  describe('Initialization and Cleanup', () => {
    it('ngAfterViewInit should initialize sections from the DOM', () => {
      expect(document.querySelectorAll).toHaveBeenCalledWith('.section');
      expect(componentAny.sections.length).toBe(3);
      expect(componentAny.sections[0].id).toBe('hero');
    });

    it('ngAfterViewInit should add wheel and touch event listeners', () => {
      spyOn(window, 'addEventListener');
      // We need a fresh component instance for this test, as listeners are added in the root beforeEach
      const newFixture = TestBed.createComponent(App);
      const newComponent = newFixture.componentInstance;
      newComponent.ngAfterViewInit();
      expect(window.addEventListener).toHaveBeenCalledWith('wheel', (newComponent as any).onScroll, { passive: false });
      expect(window.addEventListener).toHaveBeenCalledWith('touchstart', (newComponent as any).onTouchStart, { passive: false });
      expect(window.addEventListener).toHaveBeenCalledWith('touchmove', (newComponent as any).onTouchMove, { passive: false });
    });

    it('ngOnDestroy should remove all event listeners', () => {
      spyOn(window, 'removeEventListener');
      component.ngOnDestroy();
      expect(window.removeEventListener).toHaveBeenCalledWith('wheel', componentAny.onScroll);
      expect(window.removeEventListener).toHaveBeenCalledWith('touchstart', componentAny.onTouchStart);
      expect(window.removeEventListener).toHaveBeenCalledWith('touchmove', componentAny.onTouchMove);
    });
  });

  describe('Core Scrolling Logic: scrollToSection()', () => {
    it('should scroll down to the next section and manage isScrolling flag', fakeAsync(() => {
      componentAny.currentIndex = 0;
      componentAny.scrollToSection(1);

      // Check immediate effects
      expect(componentAny.isScrolling).toBeTrue();
      expect(componentAny.currentIndex).toBe(1);
      expect(mockSections[1].scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });

      // Check effects after timeout
      tick(900);
      expect(componentAny.isScrolling).toBeFalse();
    }));

    it('should scroll up to the previous section', fakeAsync(() => {
      componentAny.currentIndex = 2;
      componentAny.scrollToSection(-1);

      expect(componentAny.currentIndex).toBe(1);
      expect(mockSections[1].scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
      tick(900);
    }));

    it('should not scroll if already scrolling', () => {
      componentAny.isScrolling = true;
      componentAny.currentIndex = 0;
      componentAny.scrollToSection(1);

      expect(componentAny.currentIndex).toBe(0); // Should not change
      expect(mockSections[1].scrollIntoView).not.toHaveBeenCalled();
    });

    it('should not scroll if the target index is out of bounds (down)', () => {
      componentAny.currentIndex = 2; // Last section
      componentAny.scrollToSection(1); // Try to scroll down

      expect(componentAny.currentIndex).toBe(2);
      expect(componentAny.isScrolling).toBeFalse();
    });

    it('should not scroll if the target index is out of bounds (up)', () => {
      componentAny.currentIndex = 0; // First section
      componentAny.scrollToSection(-1); // Try to scroll up

      expect(componentAny.currentIndex).toBe(0);
      expect(componentAny.isScrolling).toBeFalse();
    });
  });

  describe('Wheel Event: onScroll()', () => {
    it('leaves Ctrl+wheel to browser zoom without changing sections', () => {
      spyOn(componentAny, 'scrollToSection');
      const event = new WheelEvent('wheel', {deltaY: 100, ctrlKey: true, cancelable: true});

      componentAny.onScroll(event);

      expect(event.defaultPrevented).toBeFalse();
      expect(componentAny.scrollToSection).not.toHaveBeenCalled();
    });

    it('should call scrollToSection with direction 1 on scroll down', () => {
      spyOn(componentAny, 'scrollToSection');
      const wheelEvent = new WheelEvent('wheel', { deltaY: 100 });
      spyOn(wheelEvent, 'preventDefault');

      componentAny.onScroll(wheelEvent);

      expect(wheelEvent.preventDefault).toHaveBeenCalled();
      expect(componentAny.scrollToSection).toHaveBeenCalledWith(1);
    });

    it('should call scrollToSection with direction -1 on scroll up', () => {
      spyOn(componentAny, 'scrollToSection');
      const wheelEvent = new WheelEvent('wheel', { deltaY: -100 });
      spyOn(wheelEvent, 'preventDefault');

      componentAny.onScroll(wheelEvent);

      expect(wheelEvent.preventDefault).toHaveBeenCalled();
      expect(componentAny.scrollToSection).toHaveBeenCalledWith(-1);
    });

    it('should ignore sideways wheel events but still keep the page from scrolling natively', () => {
      spyOn(componentAny, 'scrollToSection');
      const wheelEvent = new WheelEvent('wheel', { deltaX: 10, deltaY: 0 });
      spyOn(wheelEvent, 'preventDefault');

      componentAny.onScroll(wheelEvent);

      expect(wheelEvent.preventDefault).toHaveBeenCalled();
      expect(componentAny.scrollToSection).not.toHaveBeenCalled();
    });

    describe('with continuous input', () => {
      /** Creates a wheel event that happened at the given time (ms). */
      const wheelAt = (time: number, deltaY: number, deltaX = 0): WheelEvent => {
        const event = new WheelEvent('wheel', { deltaX, deltaY });
        Object.defineProperty(event, 'timeStamp', { value: time });
        return event;
      };

      /** Creates one wheel event per interval from vertical deltas or [deltaY, deltaX] pairs. */
      const stream = (deltas: (number | [number, number])[], interval = 16): WheelEvent[] =>
        deltas.map((delta, i) => {
          const [deltaY, deltaX] = Array.isArray(delta) ? delta : [delta, 0];
          return wheelAt(i * interval, deltaY, deltaX);
        });

      /** Vertical deltas of a trackpad swipe: the fingers speed up, then the scroll coasts for almost two seconds. */
      const swipe = (): number[] => {
        const deltas = [2, 5, 9, 14, 20, 26, 30, 28];
        for (let v = 26; v > 0.3; v *= 0.96) deltas.push(v);
        return deltas;
      };

      /** Feeds the events to the wheel handler at the time they happened. */
      const scrollWith = (events: WheelEvent[]) => {
        let now = 0;
        for (const event of events) {
          tick(event.timeStamp - now);
          now = event.timeStamp;
          componentAny.onScroll(event);
        }
        tick(componentAny.SCROLL_LOCK_MS);
      };

      it('should not scroll up when a trackpad swipe at the last section contains sideways movement or jitter', fakeAsync(() => {
        componentAny.currentIndex = 2;
        const deltas: (number | [number, number])[] = swipe();
        deltas.splice(3, 0, [0, 3]); // sideways movement
        deltas.splice(9, 0, -2);     // small reverse movement when the fingers lift off

        scrollWith(stream(deltas));

        mockSections.forEach(section => expect(section.scrollIntoView).not.toHaveBeenCalled());
        expect(componentAny.currentIndex).toBe(2);
      }));

      it('should snap only once for a trackpad swipe including its inertia', fakeAsync(() => {
        componentAny.currentIndex = 0;

        scrollWith(stream(swipe()));

        expect(mockSections[1].scrollIntoView).toHaveBeenCalledTimes(1);
        expect(mockSections[2].scrollIntoView).not.toHaveBeenCalled();
        expect(componentAny.currentIndex).toBe(1);
      }));

      it('should keep advancing while the mouse wheel keeps turning', fakeAsync(() => {
        componentAny.currentIndex = 0;

        scrollWith(stream(new Array(40).fill(100), 50));

        expect(mockSections[1].scrollIntoView).toHaveBeenCalledTimes(1);
        expect(mockSections[2].scrollIntoView).toHaveBeenCalledTimes(1);
        expect(componentAny.currentIndex).toBe(2);
      }));

      it('should keep advancing when the mouse wheel slows down while turning', fakeAsync(() => {
        componentAny.sections = Array.from({ length: 6 }, () => jasmine.createSpyObj('section', ['scrollIntoView']));
        componentAny.currentIndex = 0;

        // A notch every 100 ms for two seconds, then every 200 ms for four seconds
        const times = [
          ...Array.from({ length: 20 }, (_, i) => i * 100),
          ...Array.from({ length: 20 }, (_, i) => 2000 + i * 200),
        ];
        scrollWith(times.map(time => wheelAt(time, 100)));

        // One section per lock period: at 0, 0.9, 1.8, 2.8 and 3.8 seconds
        expect(componentAny.currentIndex).toBe(5);
      }));
    });
  });

  describe('Touch Events: onTouchStart() & onTouchMove()', () => {
    beforeEach(() => {
      spyOn(componentAny, 'scrollToSection');
    });

    it('onTouchStart should record the initial touch Y position', () => {
      const touchEvent = createTouchEvent(200);
      componentAny.onTouchStart(touchEvent);
      expect(componentAny.touchStartY).toBe(200);
    });

    it('leaves pinch zoom to the browser even after one finger lifts', () => {
      componentAny.onTouchStart(createTouchEvent(200));
      componentAny.onTouchStart(createTouchEvent(200, 300));
      const pinch = createTouchEvent(120, 380);
      componentAny.onTouchMove(pinch);
      componentAny.onTouchMove(createTouchEvent(100));

      expect(pinch.defaultPrevented).toBeFalse();
      expect(componentAny.scrollToSection).not.toHaveBeenCalled();
    });

    it('onTouchMove should not trigger scroll if swipe distance is below threshold', () => {
      componentAny.touchStartY = 200;
      const touchEvent = createTouchEvent(220); // Swipe of -20px
      spyOn(touchEvent, 'preventDefault');

      componentAny.onTouchMove(touchEvent);

      expect(touchEvent.preventDefault).not.toHaveBeenCalled();
      expect(componentAny.scrollToSection).not.toHaveBeenCalled();
    });

    it('onTouchMove should trigger scroll down on a significant swipe up', () => {
      componentAny.touchStartY = 200;
      const touchEvent = createTouchEvent(140); // Swipe up of 60px
      spyOn(touchEvent, 'preventDefault');

      componentAny.onTouchMove(touchEvent);

      expect(touchEvent.preventDefault).toHaveBeenCalled();
      expect(componentAny.scrollToSection).toHaveBeenCalledWith(1); // Swipe up -> scroll down
      expect(componentAny.touchStartY).toBe(140); // Start Y should be reset
    });

    it('onTouchMove should trigger scroll up on a significant swipe down', () => {
      componentAny.touchStartY = 200;
      const touchEvent = createTouchEvent(260); // Swipe down of 60px
      spyOn(touchEvent, 'preventDefault');

      componentAny.onTouchMove(touchEvent);

      expect(touchEvent.preventDefault).toHaveBeenCalled();
      expect(componentAny.scrollToSection).toHaveBeenCalledWith(-1); // Swipe down -> scroll up
      expect(componentAny.touchStartY).toBe(260);
    });

    it('should not process touch events if already scrolling', () => {
      componentAny.isScrolling = true;
      const startEvent = createTouchEvent(200);
      const moveEvent = createTouchEvent(100);
      spyOn(startEvent, 'preventDefault');
      spyOn(moveEvent, 'preventDefault');

      componentAny.onTouchStart(startEvent);
      componentAny.onTouchMove(moveEvent);

      expect(startEvent.preventDefault).toHaveBeenCalled();
      expect(moveEvent.preventDefault).toHaveBeenCalled();
      expect(componentAny.scrollToSection).not.toHaveBeenCalled();
    });
  });
});
