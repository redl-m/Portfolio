import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

const MAX_MOBILE_WIDTH = 1024;
const MAX_TABLET_WIDTH = 1440;

/**
 * Matches phones and tablets (any size, as long as touch is the primary input)
 * as well as narrow windows. Keep in sync with `$mobile` in src/scss/_tokens.scss.
 */
export const MOBILE_MEDIA_QUERY =
  `(max-width: ${MAX_MOBILE_WIDTH}px), (hover: none) and (pointer: coarse)`;

@Injectable({ providedIn: 'root' })
export class ViewportService {
  private readonly maxMobileWidth = MAX_MOBILE_WIDTH;
  private readonly maxTabletWidth = MAX_TABLET_WIDTH;
  private readonly mediaQuery: MediaQueryList | null =
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(MOBILE_MEDIA_QUERY) : null;

  private _isMobileView = new BehaviorSubject<boolean>(this.computeIsMobile());
  isMobileView$ = this._isMobileView.asObservable();

  constructor() {
    this.mediaQuery?.addEventListener('change', () => this.updateViewport());
    window.addEventListener('resize', this.updateViewport.bind(this));
  }

  private computeIsMobile(): boolean {
    return this.mediaQuery ? this.mediaQuery.matches : window.innerWidth <= this.maxMobileWidth;
  }

  private updateViewport() {
    const isMobile = this.computeIsMobile();
    if (isMobile !== this._isMobileView.value) {
      this._isMobileView.next(isMobile);
    }
  }

  get isMobile(): boolean {
    return this._isMobileView.value;
  }

  get getMaxMobileWidth() {
    return this.maxMobileWidth;
  }

  get getMaxTabletWidth() {
    return this.maxTabletWidth;
  }
}
