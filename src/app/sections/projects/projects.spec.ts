import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Projects} from './projects';

describe('Projects', () => {
  let component: Projects;
  let fixture: ComponentFixture<Projects>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Projects]
    })
      .compileComponents();

    fixture = TestBed.createComponent(Projects);
    component = fixture.componentInstance;
    fixture.detectChanges();

  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have a list of projects', () => {
    expect(component.projects).toBeDefined();
    expect(component.projects.length).toBeGreaterThan(0);
  });

  it('each project should have a libraryStack array', () => {
    component.projects.forEach(project => {
      expect(project.techStack).toBeDefined();
      expect(Array.isArray(project.techStack)).toBeTrue();
      expect(project.techStack.length).toBeGreaterThan(0);
    });
  });

  it('each techStack item should have name, iconUrl, and link', () => {
    component.projects.forEach(project => {
      project.techStack.forEach(tech => {
        expect(tech.name).toBeDefined();
        expect(typeof tech.name).toBe('string');
        expect(tech.iconUrl).toBeDefined();
        expect(typeof tech.iconUrl).toBe('string');
        expect(tech.link).toBeDefined();
        expect(typeof tech.link).toBe('string');
      });
    });
  });

  describe('mobile showcase', () => {
    const activeTitle = () =>
      (fixture.nativeElement.querySelector('.m-project.is-active h3') as HTMLElement | null)?.textContent?.trim();

    const stage = () => fixture.nativeElement.querySelector('.m-showcase') as HTMLElement;

    const pointer = (type: string, x: number, y = 200) =>
      stage().dispatchEvent(new PointerEvent(type, {
        pointerId: 7, isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true
      }));

    it('should start with the first project in front', () => {
      expect(component.currentIndex).toBe(0);
      expect(activeTitle()).toBe(component.projects[0].title);
    });

    it('should wrap around when going past either end', () => {
      component.prevProject();
      expect(component.currentIndex).toBe(component.projects.length - 1);

      component.nextProject();
      expect(component.currentIndex).toBe(0);
    });

    it('should bring the chosen project to the front and make the others inert', () => {
      component.goToProject(1);
      fixture.detectChanges();

      expect(activeTitle()).toBe(component.projects[1].title);
      const contents = fixture.nativeElement.querySelectorAll('.m-project .project-content');
      contents.forEach((content: HTMLElement, i: number) => {
        expect(content.hasAttribute('inert')).toBe(i !== 1);
      });
    });

    it('should bring a card waiting behind the front card forward when tapped', () => {
      const cards = fixture.nativeElement.querySelectorAll('.m-project');
      (cards[2] as HTMLElement).click();
      fixture.detectChanges();

      expect(component.currentIndex).toBe(2);
      expect(activeTitle()).toBe(component.projects[2].title);
    });

    it('should navigate with the arrows and dots', () => {
      const nav: HTMLElement = fixture.nativeElement.querySelector('.project-nav');
      (nav.querySelector('[aria-label="Next project"]') as HTMLElement).click();
      fixture.detectChanges();

      expect(component.currentIndex).toBe(1);
      expect(nav.querySelectorAll('.dot')[1].classList).toContain('is-active');

      (nav.querySelectorAll('.dot')[0] as HTMLElement).click();
      expect(component.currentIndex).toBe(0);
    });

    it('should switch projects on a horizontal swipe and swallow the click that follows it', () => {
      pointer('pointerdown', 400);
      pointer('pointermove', 380);
      pointer('pointermove', 100);
      pointer('pointerup', 90);
      fixture.detectChanges();

      expect(component.currentIndex).toBe(1);

      const click = new MouseEvent('click', { bubbles: true, cancelable: true });
      stage().querySelector('.m-project.is-active h3')!.dispatchEvent(click);
      expect(click.defaultPrevented).toBeTrue();
    });

    it('should leave vertical drags to page scrolling', () => {
      pointer('pointerdown', 200, 200);
      pointer('pointermove', 204, 240);
      pointer('pointermove', 60, 260);
      pointer('pointerup', 50, 260);
      fixture.detectChanges();

      expect(component.currentIndex).toBe(0);
    });
  });
});
