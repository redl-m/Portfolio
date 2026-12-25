import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Experience } from './experience';
import { ViewportService } from '../../services/viewport.service';
import { of } from 'rxjs';

describe('ExperienceComponent', () => {
  let component: Experience;
  let fixture: ComponentFixture<Experience>;
  let mockViewportService: jasmine.SpyObj<ViewportService>;

  beforeEach(async () => {
    mockViewportService = jasmine.createSpyObj('ViewportService', ['isMobileView$']);
    mockViewportService.isMobileView$ = of(false);

    await TestBed.configureTestingModule({
      imports: [Experience],
      providers: [{ provide: ViewportService, useValue: mockViewportService }]
    }).compileComponents();

    fixture = TestBed.createComponent(Experience);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the timeline component', () => {
    expect(component).toBeTruthy();
  });

  it('should generate the correct number of years', () => {
    const expectedYears = component.endYear - component.startYear + 2;
    expect(component.years.length).toBe(expectedYears);
  });

  it('should calculate correct desktop bar style', () => {
    const style = component.getDesktopBarStyle(2019, 2020);
    expect(style.left).toContain('%');
    expect(style.width).toContain('%');
  });

  it('should format periods as month and year', () => {
    const bsc = component.experiences.find(e => e.id === 7)!;
    expect(component.formatPeriod(bsc)).toBe('Oct 2023 – Jun 2026');
    const civilService = component.experiences.find(e => e.id === 4)!;
    expect(component.formatPeriod(civilService)).toBe('Oct 2022 – Jul 2023');
  });

  it('should list mobile items newest first and filter them by type', () => {
    const starts = component.mobileItems.map(e => e.startYear);
    expect(starts).toEqual([...starts].sort((a, b) => b - a));
    expect(component.mobileItems.length).toBe(component.experiences.length);

    component.toggleMobileFilter('work');
    expect(component.mobileFilter).toBe('work');
    expect(component.mobileItems.every(e => e.type === 'work')).toBeTrue();

    component.toggleMobileFilter('education');
    expect(component.mobileItems.every(e => e.type === 'education')).toBeTrue();

    component.toggleMobileFilter('education');
    expect(component.mobileFilter).toBe('all');
    expect(component.mobileItems.length).toBe(component.experiences.length);
  });

  it('should only return links with a target', () => {
    const item = { ...component.experiences[0], info: { title: '', description: '', links: [{url: '', text: 'x'}, {url: 'https://a.b', text: 'y'}] } };
    expect(component.validLinks(item).map(l => l.text)).toEqual(['y']);
  });

  it('should reset the detail tabs when opening an item on mobile', () => {
    component.isMobileView = true;
    component.activeTab = 'thesis';
    component.activeSkillIndex = 2;
    component.onSelectItem(component.experiences.find(e => e.info.academicDetails)!);
    expect(component.activeTab).toBe('overview');
    expect(component.activeSkillIndex).toBe(0);
  });

  it('should update selectedExperience on mobile item select', () => {
    component.isMobileView = true;
    const item = component.experiences[0];
    component.onSelectItem(item);
    expect(component.selectedExperience).toBe(item);
  });

  it('should not update selectedExperience if not in mobile view', () => {
    component.isMobileView = false;
    const item = component.experiences[0];
    component.onSelectItem(item);
    expect(component.selectedExperience).toBeNull();
  });

  it('should clear selectedExperience on modal close', () => {
    component.selectedExperience = component.experiences[0];
    component.closeModal();
    expect(component.selectedExperience).toBeNull();
  });

  it('should not prevent default navigation when clicking links inside the mobile work or education details dialog', () => {
    component.isMobileView = true;
    const root: HTMLElement = fixture.nativeElement;

    const assertLinkClickNotPrevented = (dialog: HTMLDialogElement, link: HTMLAnchorElement) => {
      const closeSpy = spyOn(dialog, 'close').and.callThrough();
      let preventedAfterDialog: boolean | undefined;
      root.addEventListener('click', (e) => {
        preventedAfterDialog = e.defaultPrevented;
        e.preventDefault(); // Prevent real navigation in Karma.
      }, { once: true });

      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      expect(preventedAfterDialog).toBeFalse();
      expect(closeSpy).not.toHaveBeenCalled();
      return closeSpy;
    };

    const workItem = component.experiences.find(e => e.type === 'work' && e.info.links?.length)!;
    component.onSelectItem(workItem);
    fixture.detectChanges();

    const workDialog = root.querySelector<HTMLDialogElement>('dialog.m-sheet')!;
    const workLink = workDialog.querySelector<HTMLAnchorElement>('.work-links a')!;
    assertLinkClickNotPrevented(workDialog, workLink);
    component.closeModal();
    fixture.detectChanges();

    const degreeItem = component.experiences.find(e => e.type === 'education' && e.info.academicDetails && e.info.links?.length)!;
    component.onSelectItem(degreeItem);
    fixture.detectChanges();

    const degreeDialog = root.querySelector<HTMLDialogElement>('dialog.m-sheet')!;
    const degreeLink = degreeDialog.querySelector<HTMLAnchorElement>('.degree-summary a')!;
    const degreeCloseSpy = assertLinkClickNotPrevented(degreeDialog, degreeLink);

    // Clicking directly on the dialog backdrop should still close it.
    degreeDialog.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(degreeCloseSpy).toHaveBeenCalled();
    component.closeModal();
  });

  it('should unsubscribe on destroy', () => {
    const spy = spyOn(component['resizeSubscription']!, 'unsubscribe');
    component.ngOnDestroy();
    expect(spy).toHaveBeenCalled();
  });

  it('should handle hover for work item', () => {
    component.isMobileView = false;
    const item = component.experiences.find(e => e.type === 'work')!;
    component.onHover(item);
    expect(component.hoveredWorkItem).toBe(item);
  });

  it('should render a reference excerpt only when one is provided', () => {
    const item = component.experiences.find(e => e.info.workShowcase?.length)!;
    component.onHover(item);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.work-reference')).toBeNull();

    item.info.referenceExcerpt = 'PLACEHOLDER - Replace with an approved excerpt before publishing.';
    item.info.referenceExcerptPlaceholder = true;
    fixture.detectChanges();
    const reference = root.querySelector<HTMLDetailsElement>('.work-reference')!;
    expect(reference.querySelector('summary')?.textContent).toContain('Preview placeholder');
    expect(reference.querySelector('blockquote')?.textContent).toBe('PLACEHOLDER - Replace with an approved excerpt before publishing.');
    expect(reference.querySelector('a')).toBeNull();

    item.info.referenceExcerpt = 'Approved excerpt supplied by the employer.';
    item.info.referenceExcerptPlaceholder = false;
    fixture.detectChanges();
    expect(reference.querySelector('summary')?.textContent).toContain('Read reference excerpt');
    expect(reference.querySelector('blockquote')?.textContent).toBe('Approved excerpt supplied by the employer.');
  });

  it('should handle hover for education item', () => {
    component.isMobileView = false;
    const item = component.experiences.find(e => e.type === 'education')!;
    component.onHover(item);
    expect(component.hoveredEducationItem).toBe(item);
  });

  it('should show the selected skill and its proficiency values when returning to the same bar', () => {
    const degree = component.experiences.find(e => e.info.academicDetails?.skills.length)!;
    const root: HTMLElement = fixture.nativeElement;
    component.onHover(degree);
    fixture.detectChanges();

    root.querySelectorAll<HTMLButtonElement>('.skill-areas button')[1].click();
    component.onHover(degree);
    fixture.detectChanges();

    const tool = degree.info.academicDetails!.skills[1].tools[0];
    expect(root.querySelector('.proficiencies dt')?.textContent).toBe(tool.name);
    expect(root.querySelector('.proficiencies dd')?.textContent?.trim()).toBe(`${tool.proficiency}%`);
  });

  it('should open the first phase instead of empty skills when switching to a degree without ratings', () => {
    const [bachelor, master] = component.experiences.filter(e => e.info.academicDetails);
    const root: HTMLElement = fixture.nativeElement;
    component.onHover(bachelor);
    component.setActivePhase(2);
    component.setActiveTab('thesis');
    component.onHover(master);
    fixture.detectChanges();

    expect(root.querySelector('.degree-tabs')?.textContent).not.toContain('Skills');
    expect(root.querySelector('.phase-courses li')?.textContent).toBe(master.info.academicDetails!.phases[0].courses[0]);
  });

  it('should clear hovered items on null hover', () => {
    component.isMobileView = false;
    component.hoveredWorkItem = component.experiences.find(e => e.type === 'work')!;
    component.hoveredEducationItem = component.experiences.find(e => e.type === 'education')!;
    component.onHover(null);
    expect(component.hoveredWorkItem).toBeTruthy(); // hide is delayed
    expect(component.hoveredEducationItem).toBeTruthy();
  });

  it('should mark mouse inside info window on enter', () => {
    component.onInfoEnter('work');
    expect((component as any).isMouseInsideWorkInfoWindow).toBeTrue();
    component.onInfoEnter('education');
    expect((component as any).isMouseInsideEducationInfoWindow).toBeTrue();
  });

  it('should mark mouse outside info window on leave and schedule hide', () => {
    const spy = spyOn<any>(component, 'scheduleHide');
    component.onInfoLeave('work');
    expect(spy).toHaveBeenCalledWith('work');
    component.onInfoLeave('education');
    expect(spy).toHaveBeenCalledWith('education');
  });
});
