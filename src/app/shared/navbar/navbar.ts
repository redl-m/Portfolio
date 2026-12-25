import {afterNextRender, AfterViewInit, Component, ElementRef, HostListener, Injector, NgZone, OnDestroy, ViewChild} from '@angular/core';
import {NgClass} from '@angular/common';
import {animate, style, transition, trigger} from '@angular/animations';
import { ThemeService } from '../../services/theme.service';
import { ViewportService } from '../../services/viewport.service';
import { Subscription } from 'rxjs';

const SECTION_MARKER_PERCENT = 30;

interface NavLink {
  id: string;
  label: string;
  short: string;
}

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [NgClass],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.scss'],
  animations: [
    // Subtle fade-in whenever the section label in the mobile bar changes
    trigger('labelSwap', [
      transition('* => *', [
        style({opacity: 0, transform: 'translateY(4px)'}),
        animate('300ms ease', style({opacity: 1, transform: 'none'})),
      ])
    ])
  ]
})
export class Navbar implements AfterViewInit, OnDestroy {

  @ViewChild('mobileBar') mobileBar?: ElementRef<HTMLElement>;

  readonly links: NavLink[] = [
    { id: 'start', label: 'Start', short: 'Start' },
    { id: 'about', label: 'About Me', short: 'About Me' },
    { id: 'research', label: 'Research & Publications', short: 'Research' },
    { id: 'projects', label: 'Projects', short: 'Projects' },
    { id: 'experience', label: 'Education & Experience', short: 'Experience' },
  ];

  // ID of the section that is currently in view
  active = '';

  isMobileMenuOpen = false;
  isDarkMode = false;

  // Subscription for dark mode
  private themeSub!: Subscription;
  private viewportSub?: Subscription;

  #io?: IntersectionObserver;
  private readonly orientation = window.matchMedia('(orientation: portrait)');
  private sectionStart = 0;
  private lastScrollY = 0;
  private scrollTicking = false;

  constructor(
    private themeService: ThemeService,
    private zone: NgZone,
    private viewportService: ViewportService,
    private injector: Injector,
  ) {
    // Subscribe to theme changes
    this.themeSub = this.themeService.darkMode$.subscribe(isDark => {
      this.isDarkMode = isDark;
      document.documentElement.classList.toggle('dark', isDark);
      document.querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', isDark ? '#121217' : '#f4f4f9');
    });

    // On init, sync HTML class with current theme
    document.documentElement.classList.toggle('dark', this.themeService.isDarkMode);
  }


  /**
   * Short label of the section currently in view (shown in the mobile app bar).
   */
  get activeShortLabel(): string {
    return this.links.find(l => l.id === this.active)?.short ?? 'Start';
  }


  /**
   * Toggles the mobile menu.
   */
  toggleMobileMenu(): void {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
    document.body.classList.toggle('no-scroll', this.isMobileMenuOpen);
    if (this.isMobileMenuOpen) {
      this.mobileBar?.nativeElement.classList.remove('is-hidden');
    }
  }


  /**
   * Closes the mobile menu and navigates to the clicked section.
   */
  closeMenuAndNavigate(): void {
    if (this.isMobileMenuOpen) {
      this.toggleMobileMenu();
    }
  }


  /**
   * Closes the mobile menu with the escape key.
   */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMenuAndNavigate();
  }


  /**
   * Switches theme via service.
   */
  toggleDarkMode(): void {
    this.themeService.setDarkMode(!this.isDarkMode);
  }


  /**
   * Sets up intersection observer, smooth scrolling and the mobile app bar behaviour.
   */
  ngAfterViewInit(): void {
    const sectionIds = this.links.map(l => l.id);

    // Set up intersection observer to track active section
    this.#io = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this.active = entry.target.id;
            this.sectionStart = window.scrollY + entry.boundingClientRect.top;
          }
        }
      },
      { rootMargin: `-${SECTION_MARKER_PERCENT}% 0px -${100 - SECTION_MARKER_PERCENT}% 0px` }
    );

    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el) { this.#io.observe(el); }
    }

    // Smooth scroll on in-page link clicks (delegated, so links rendered later work too)
    document.addEventListener('click', this.onDocumentClick);

    // Mobile bar: hide on scroll down, reveal on scroll up
    this.zone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onWindowScroll, { passive: true });
      this.orientation.addEventListener('change', this.onOrientationChange);
    });

    // Never keep the mobile menu open when switching to the desktop layout
    this.viewportSub = this.viewportService.isMobileView$.subscribe(isMobile => {
      if (!isMobile) {
        this.closeMenuAndNavigate();
      }
      // Zoom switches scrollers; wait for the new layout's section heights before restoring position.
      const current = document.getElementById(this.active);
      if (current) {
        afterNextRender(() => {
          current.scrollIntoView({ behavior: 'instant' });
          this.sectionStart = window.scrollY + current.getBoundingClientRect().top;
        }, { injector: this.injector });
      }
    });
  }


  private onOrientationChange = () => {
    if (!this.viewportService.isMobile) return;
    const current = document.getElementById(this.active);
    if (!current) return;

    const offset = this.lastScrollY - this.sectionStart;
    const { top, bottom, height } = current.getBoundingClientRect();
    this.sectionStart = window.scrollY + top;
    // Other overlays restore their own trigger when dismissed.
    if (!this.isMobileMenuOpen && document.body.classList.contains('no-scroll')) return;

    // Keep native scroll anchoring unless reflow left the page at the old document
    // offset, moved the marker into another section or hid its heading behind the bar.
    const marker = window.innerHeight * SECTION_MARKER_PERCENT / 100;
    const barBottom = Math.max(0, this.mobileBar?.nativeElement.getBoundingClientRect().bottom ?? 0);
    const lostSection = top > marker || bottom < marker;
    const coveredHeading = offset <= 0 && top < barBottom;
    if (window.scrollY === this.lastScrollY || lostSection || coveredHeading) {
      const position = offset <= 0 ? -barBottom : Math.min(offset, Math.max(0, height - window.innerHeight));
      window.scrollTo({ top: this.sectionStart + position, behavior: 'instant' });
    }
    this.lastScrollY = window.scrollY;
  };


  private onDocumentClick = (event: MouseEvent) => {
    const anchor = (event.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    const href = anchor?.getAttribute('href');
    if (!href || href.length < 2) return;

    const targetEl = document.getElementById(href.substring(1));
    if (!targetEl) return;

    event.preventDefault();
    this.closeMenuAndNavigate();

    if (this.viewportService.isMobile) {
      this.scrollToSectionMobile(targetEl);
    } else {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };


  /**
   * Scrolls the window to a section on mobile, leaving room for the floating bar only
   * when it will be visible (it hides while scrolling down and reappears when scrolling up).
   * @param target The section to scroll to.
   */
  private scrollToSectionMobile(target: HTMLElement): void {
    const top = target.getBoundingClientRect().top + window.scrollY;
    const goingDown = top > window.scrollY;
    const bar = this.mobileBar?.nativeElement;
    const barSpace = bar && !goingDown ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({ top: Math.max(top - barSpace - 8, 0), behavior: reduceMotion ? 'auto' : 'smooth' });
  }


  private onWindowScroll = () => {
    if (this.scrollTicking) return;
    this.scrollTicking = true;

    requestAnimationFrame(() => {
      this.scrollTicking = false;
      const bar = this.mobileBar?.nativeElement;
      if (!bar) return;

      const y = Math.max(window.scrollY, 0);
      const delta = y - this.lastScrollY;

      if (!this.isMobileMenuOpen && Math.abs(delta) > 6) {
        bar.classList.toggle('is-hidden', delta > 0 && y > 140);
        this.lastScrollY = y;
      } else if (y <= 0) {
        bar.classList.remove('is-hidden');
        this.lastScrollY = 0;
      }

    });
  };


  /**
   * Removes services on destruction.
   */
  ngOnDestroy(): void {
    this.#io?.disconnect();
    document.removeEventListener('click', this.onDocumentClick);
    window.removeEventListener('scroll', this.onWindowScroll);
    this.orientation.removeEventListener('change', this.onOrientationChange);
    document.body.classList.remove('no-scroll');
    this.themeSub.unsubscribe();
    this.viewportSub?.unsubscribe();
  }
}
