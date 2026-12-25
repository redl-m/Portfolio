import { ComponentFixture, TestBed } from '@angular/core/testing';
import { About } from './about';
import { ViewportService } from '../../services/viewport.service';
import { Subject } from 'rxjs';
import { NO_ERRORS_SCHEMA, ElementRef } from '@angular/core';
import * as L from 'leaflet';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

// About is a standalone component, so import it directly
describe('About Component', () => {
  let component: About;
  let fixture: ComponentFixture<About>;
  let mobileSubject: Subject<boolean>;

  beforeEach(async () => {
    mobileSubject = new Subject<boolean>();
    const viewportServiceStub: Partial<ViewportService> = {
      isMobileView$: mobileSubject.asObservable(),
    };

    await TestBed.configureTestingModule({
      imports: [About, NoopAnimationsModule],
      providers: [
        { provide: ViewportService, useValue: viewportServiceStub }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(About);
    component = fixture.componentInstance;

    // Provide a fake bar element for showBar positioning
    const barDiv = document.createElement('div');
    component.barEl = new ElementRef<HTMLDivElement>(barDiv);
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  describe('ngOnInit', () => {
    beforeEach(() => component.ngOnInit());

    it('should subscribe and set isMobileView true', () => {
      mobileSubject.next(true);
      expect(component.isMobileView).toBeTrue();
    });

    it('should close mobile overlays when switching to desktop', () => {
      mobileSubject.next(true);
      component.activeTrip = component.trips[0];
      component.mapExpanded = true;
      mobileSubject.next(false);
      expect(component.isMobileView).toBeFalse();
      expect(component.activeTrip).toBeNull();
      expect(component.mapExpanded).toBeFalse();
    });
  });

  describe('toggleMap', () => {
    it('should toggle the showMap flag', () => {
      component.showMap = false;
      component.toggleMap();
      expect(component.showMap).toBeTrue();
      component.toggleMap();
      expect(component.showMap).toBeFalse();
    });
  });

  describe('trip photo sheet', () => {
    afterEach(() => document.body.classList.remove('no-scroll'));

    it('should open and close a trip', () => {
      const trip = component.trips[0];
      component.openTrip(trip);
      expect(component.activeTrip).toBe(trip);
      expect(component.photoIndex).toBe(0);
      expect(document.body.classList.contains('no-scroll')).toBeTrue();

      component.closeTrip();
      expect(component.activeTrip).toBeNull();
      expect(document.body.classList.contains('no-scroll')).toBeFalse();
    });

    it('should close the trip sheet first on escape', () => {
      component.openTrip(component.trips[0]);
      component.mapExpanded = true;
      component.onEscape();
      expect(component.activeTrip).toBeNull();
      expect(component.mapExpanded).toBeTrue();
    });
  });

  describe('onMapReady', () => {
    let mockMap: any;
    let container: HTMLDivElement;

    beforeEach(() => {
      // Prepare a container for overlays
      container = document.createElement('div');
      container.style.position = 'static';

      // Mock map methods and properties
      mockMap = jasmine.createSpyObj('map', [
        'getContainer', 'on', 'fitBounds', 'latLngToContainerPoint', 'addLayer'
      ]);
      mockMap.getContainer.and.returnValue(container);
      mockMap.scrollWheelZoom = jasmine.createSpyObj('scrollWheelZoom', ['disable', 'enable']);
      mockMap.fitBounds.and.returnValue(null);
      mockMap.latLngToContainerPoint.and.returnValue({ x: 50, y: 50 });
      mockMap.on.and.callFake((event: string, fn: any) => {});
      mockMap.addLayer.and.callFake(() => {});

      // Provide remove method stub for cleanup in ngOnDestroy
      mockMap.remove = jasmine.createSpy('remove');

      // No stubbing of L imports; use real methods
    });

    it('should assign map instance', () => {
      component.onMapReady(mockMap as L.Map);
      expect((component as any).map).toBe(mockMap);
    });

    it('should append two overlays to the map container', () => {
      // Setup: Ensure we are in desktop view so both overlays are added
      component.isMobileView = false;
      component.isTabletView = false;
      component.onMapReady(mockMap as L.Map);

      const overlays = container.querySelectorAll('.map-zoomOverlay');

      expect(overlays.length).toBe(2);
    });
  });
});
