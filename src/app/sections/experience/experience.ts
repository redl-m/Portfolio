import {Component, ElementRef, OnInit, OnDestroy, NgZone, ViewChild} from '@angular/core';
import {NgClass, NgForOf, NgIf, NgStyle, NgTemplateOutlet} from '@angular/common';
import {Subscription} from 'rxjs';
import {ViewportService} from '../../services/viewport.service';


/**
 * Calculates the precise float representation of a date (e.g., 2025.45).
 * Handles leap years correctly.
 *
 * @param day The day of the month (1-31).
 * @param month The month (1-12).
 * @param year The full year (e.g., 2025).
 * @param endOfDay (Optional) If true, calculates the end of that day.
 * @returns A float representing the date as fraction of the year.
 */
function getYearFloat(day: number, month: number, year: number, endOfDay: boolean = false): number {

  // Leap year check
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  const daysInYear = isLeap ? 366 : 365;

  // Days in each month
  const daysInMonth = [31, (isLeap ? 29 : 28), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  // Calculate the number of days
  let dayOfYear = 0;
  for (let i = 0; i < month - 1; i++) {
    dayOfYear += daysInMonth[i];
  }
  dayOfYear += day; // Add the current days of this month

  // Adjust for start or end of the day
  const completedDays = endOfDay ? dayOfYear : (dayOfYear - 1);

  // Calculate fraction and return
  const yearFraction = completedDays / daysInYear;

  return year + yearFraction;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Converts a float year (see getYearFloat) back into a short "Mon YYYY" label.
 *
 * @param value The float representation of a date.
 * @returns A label such as "Oct 2023".
 */
function formatYearFloat(value: number): string {
  const year = Math.floor(value);
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  const daysInMonth = [31, (isLeap ? 29 : 28), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const dayOfYear = Math.floor((value - year) * (isLeap ? 366 : 365) + 1e-6);

  let month = 0;
  let passedDays = 0;
  while (month < 11 && dayOfYear >= passedDays + daysInMonth[month]) {
    passedDays += daysInMonth[month];
    month++;
  }
  return `${MONTHS[month]} ${year}`;
}

export type TimelineFilter = 'all' | 'education' | 'work';

// --- Support Interfaced for Data Structures ---

export interface Link {
  url: string;
  text: string;
}

export interface Tool {
  name: string;
  proficiency: number; // 0 to 100
}

export interface Skill {
  name: string;
  tools: Tool[];
}

export interface Phase {
  title: string;
  courses: string[];
}

export interface Thesis {
  title: string;
  abstract: string;
  grade?: string | number;
  links?: Link[];
}

export interface WorkHighlight {
  title: string;
  description: string;
}

// --- Data Structures ---
export interface ExperienceInfo {
  title: string;
  description: string;
  links?: { url: string; text: string }[];
  academicDetails?: AcademicDetails;
  workShowcase?: WorkHighlight[];
  referenceExcerpt?: string;
  referenceExcerptPlaceholder?: boolean;
}

export interface ExperienceItem {
  id: number;
  startYear: number;
  endYear: number;
  type: 'work' | 'education';
  info: ExperienceInfo;
  parentId?: number; // Nested events
  isOverlay?: boolean;
}

export interface AcademicDetails {
  thesisType: string; // e.g., "Bachelor's Thesis" or "Master's Thesis"
  skills: Skill[];
  phases: Phase[];
  thesis: Thesis;
}

// --- Component ---
@Component({
  selector: 'app-experience',
  templateUrl: './experience.html',
  styleUrls: ['./experience.scss'],
  standalone: true,
  imports: [NgStyle, NgForOf, NgClass, NgIf, NgTemplateOutlet]
})
export class Experience implements OnInit, OnDestroy {

  // --- Timeline Configuration ---
  startYear = 2018;
  endYear = 2029;  // This +1 gets displayed on the timeline
  years: number[] = [];

  // --- State Management ---
  experiences: ExperienceItem[] = EXPERIENCES;
  hoveredWorkItem: ExperienceItem | null = null;
  hoveredEducationItem: ExperienceItem | null = null;
  selectedExperience: ExperienceItem | null = null;
  isMobileView = false;
  isWorkLabelHovered = false;
  isEducationLabelHovered = false;
  instantHoverId: number | null = null;

  private resizeSubscription: Subscription | null = null;

  // --- Hover Persistence Logic ---
  private hideTimeoutWork: any = null;
  private hideTimeoutEducation: any = null;
  private isMouseInsideWorkInfoWindow = false;
  private isMouseInsideEducationInfoWindow = false;

  // --- Info Window Tabbing Logic ---
  activeTab: 'overview' | 'journey' | 'thesis' = 'overview';
  activeSkillIndex: number = 0; // Defaults to the first skill tile
  activePhaseIndex: number = 0; // Defaults to the first study phase

  // --- Mobile Timeline ---
  mobileFilter: TimelineFilter = 'all';
  mobileItems: ExperienceItem[] = [];
  private studyTrigger?: HTMLButtonElement;

  @ViewChild('studyDialog')
  set studyDialog(dialog: ElementRef<HTMLDialogElement> | undefined) {
    dialog?.nativeElement.showModal();
  }


  /**
   * Constructs the Experience component.
   * @param zone NgZone to run change detection for subscriptions outside of Angular's context.
   * @param viewportService Service to detect viewport changes (e.g., mobile vs. desktop).
   */
  constructor(private zone: NgZone, private viewportService: ViewportService) {
    this.years = Array.from(
      {length: this.endYear - this.startYear + 2},
      (_, i) => this.startYear + i
    );
    this.updateMobileItems();
  }


  /**
   * Initializes the component. Subscribes to viewport changes to toggle mobile view
   * and clean up state when switching from mobile to desktop.
   */
  ngOnInit(): void {
    this.resizeSubscription = this.viewportService.isMobileView$.subscribe((isMobile) => {
      this.zone.run(() => {
        this.isMobileView = isMobile;

        if (!this.isMobileView) {
          this.selectedExperience = null;
          this.studyTrigger = undefined;
          document.body.classList.remove('no-scroll');
        } else if (this.hoveredEducationItem?.info.academicDetails) {
          this.hoveredEducationItem = null;
          this.isMouseInsideEducationInfoWindow = false;
          this.instantHoverId = null;
        }
      });
    });
  }


  /**
   * Cleans up the component on destruction. Unsubscribes from observables
   * to prevent memory leaks.
   */
  ngOnDestroy(): void {
    this.resizeSubscription?.unsubscribe();
    if (this.selectedExperience) document.body.classList.remove('no-scroll');
  }


  /**
   * Calculates the dynamic CSS styles for an experience bar in the desktop timeline.
   * @param start The start year of the experience, can be a float for months in percentages.
   * @param end The end year of the experience, can be a float for months in percentages.
   * @returns A style object with `left` and `width` percentages.
   */
  getDesktopBarStyle(start: number, end: number): { [key: string]: string } {
    const totalDuration = this.endYear - this.startYear + 1;
    const startPercent = ((start - this.startYear) / totalDuration) * 100;
    const widthPercent = Math.max(((end - start) / totalDuration) * 100, 0.5); // Use Math.max to ensure a minimum width for very short events

    return {
      left: `${startPercent}%`,
      width: `${widthPercent}%`
    };
  }

  get activeWorkItem(): ExperienceItem | null {
    if (this.isMobileView) {
      return this.selectedExperience?.type === 'work' ? this.selectedExperience : null;
    }
    return this.hoveredWorkItem;
  }


  /**
   * Handles the click event on an experience item in mobile view.
   * Sets the selected item to display its details in a modal and prevents background scrolling.
   * @param item The ExperienceItem that was clicked.
   * @param trigger The timeline button to return to when the dialog closes.
   */
  onSelectItem(item: ExperienceItem, trigger?: HTMLButtonElement): void {
    if (!this.isMobileView) return;
    this.studyTrigger = trigger;
    this.selectedExperience = item;
    this.resetStudyView(item);
    document.body.classList.add('no-scroll');
  }


  /**
   * Closes the experience details modal in mobile view and restores background scrolling.
   */
  closeModal(): void {
    this.selectedExperience = null;
    document.body.classList.remove('no-scroll');
    // Rotation can move the original timeline entry out of view while the page is locked.
    this.studyTrigger?.focus({preventScroll: true});
    this.studyTrigger?.scrollIntoView({block: 'nearest', behavior: 'instant'});
    this.studyTrigger = undefined;
  }


  /**
   * Closes the mobile details dialog when clicking directly on its backdrop.
   * Uses a void handler so Angular does not call preventDefault() on clicks inside the dialog.
   */
  onDialogClick(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) {
      dialog.close();
    }
  }


  /**
   * Keeps wheel scrolling contained within a scrollable detail card without
   * preventing default wheel behavior when the card does not overflow.
   */
  onCardWheel(card: HTMLElement, event: WheelEvent): void {
    if (card.scrollHeight > card.clientHeight) {
      event.stopPropagation();
    }
  }


  /**
   * Filters the mobile timeline by experience type.
   * @param filter The type to show, or 'all'.
   */
  setMobileFilter(filter: TimelineFilter): void {
    this.mobileFilter = filter;
    this.updateMobileItems();
  }


  /**
   * Shows only one type in the mobile timeline, or everything again when tapped twice.
   * @param type The experience type that was tapped.
   */
  toggleMobileFilter(type: 'education' | 'work'): void {
    this.setMobileFilter(this.mobileFilter === type ? 'all' : type);
  }


  /**
   * Returns the calendar year an experience started in.
   * @param item The ExperienceItem to check.
   */
  yearOf(item: ExperienceItem): number {
    return Math.floor(item.startYear);
  }


  /**
   * Formats the period of an experience, e.g. "Oct 2023 – Jun 2026".
   * @param item The ExperienceItem to format.
   */
  formatPeriod(item: ExperienceItem): string {
    const start = formatYearFloat(item.startYear);
    // End dates may lie exactly on the start of the following day
    const end = formatYearFloat(item.endYear - 1e-7);
    return start === end ? start : `${start} – ${end}`;
  }


  /**
   * Returns only the links of an experience that actually point somewhere.
   * @param item The ExperienceItem whose links should be returned.
   */
  validLinks(item: ExperienceItem): Link[] {
    return (item.info.links ?? []).filter(link => !!link.url);
  }


  /**
   * Recomputes the (newest first) list shown in the mobile timeline.
   * @private
   */
  private updateMobileItems(): void {
    this.mobileItems = this.experiences
      .filter(e => this.mobileFilter === 'all' || e.type === this.mobileFilter)
      .sort((a, b) => b.startYear - a.startYear);
  }


  /**
   * Handles hover events, treating work and education windows independently.
   * @param item The ExperienceItem being hovered, or null if the mouse leaves all items.
   */
  onHover(item: ExperienceItem | null): void {
    if (this.isMobileView) return;

    this.instantHoverId = item ? item.id : null;
    const FADE_TRANSITION_DURATION = 200;

    // Mouse is hovering over a timeline bar
    if (item) {
      // Work logic
      if (item.type === 'work') {
        // Clear work item timeout
        if (this.hideTimeoutWork !== null) {
          clearTimeout(this.hideTimeoutWork);
          this.hideTimeoutWork = null;
        }

        // Transitioning to another work item
        if (this.hoveredWorkItem && this.hoveredWorkItem.id !== item.id) {
          this.hoveredWorkItem = null;
          setTimeout(() => {
            this.hoveredWorkItem = item;
          }, FADE_TRANSITION_DURATION);
        } else if (!this.hoveredWorkItem) {
          this.hoveredWorkItem = item;
        }

        // Education logic
      } else {
        // Clear education item timeout
        if (this.hideTimeoutEducation !== null) {
          clearTimeout(this.hideTimeoutEducation);
          this.hideTimeoutEducation = null;
        }

        if (this.hoveredEducationItem?.id === item.id) return;

        if (item.info.academicDetails) {
          this.resetStudyView(item);
          this.hoveredEducationItem = item;
        } else if (this.hoveredEducationItem) {
          this.hoveredEducationItem = null;
          setTimeout(() => {
            this.hoveredEducationItem ??= item;
          }, FADE_TRANSITION_DURATION);
        } else {
          this.hoveredEducationItem = item;
        }
      }
      // Mouse has left all timeline bars
    } else {
      // Schedule both timers
      this.scheduleHide('work');
      this.scheduleHide('education');
    }
  }


  /**
   * Handles the mouse entering an info window in desktop view.
   * This cancels any scheduled timeout to hide the window, keeping it visible.
   * @param type The type of info window ('work' or 'education').
   */
  onInfoEnter(type: 'work' | 'education'): void {
    if (type === 'work') {
      this.isMouseInsideWorkInfoWindow = true;
      if (this.hideTimeoutWork !== null) {
        clearTimeout(this.hideTimeoutWork);
        this.hideTimeoutWork = null;
      }
    } else {
      this.isMouseInsideEducationInfoWindow = true;
      if (this.hideTimeoutEducation !== null) {
        clearTimeout(this.hideTimeoutEducation);
        this.hideTimeoutEducation = null;
      }
    }
  }


  /**
   * Handles the mouse leaving an info window in desktop view.
   * This schedules the window to be hidden after a short delay.
   * @param type The type of info window ('work' or 'education').
   */
  onInfoLeave(type: 'work' | 'education'): void {
    if (type === 'work') {
      this.isMouseInsideWorkInfoWindow = false;
      this.scheduleHide('work');
    } else {
      this.isMouseInsideEducationInfoWindow = false;
      this.scheduleHide('education');
    }
  }


  /**
   * Schedules an info window to be hidden after a delay. This is only triggered
   * if the mouse is not over the corresponding experience bar or the info window itself.
   * @param type The type of info window to schedule for hiding.
   */
  private scheduleHide(type: 'work' | 'education'): void {
    const HIDE_DELAY = 1500;

    if (type === 'work') {
      // Do not reset the counter if one is already running
      if (this.hideTimeoutWork !== null) return;

      // Only hide if the mouse is not currently inside the info window
      if (this.hoveredWorkItem && !this.isMouseInsideWorkInfoWindow) {
        this.hideTimeoutWork = setTimeout(() => {
          this.hoveredWorkItem = null;
          this.hideTimeoutWork = null;
        }, HIDE_DELAY);
      }
    } else {
      // Do not reset the counter if one is already running
      if (this.hideTimeoutEducation !== null) return;

      // Only hide if the mouse is not currently inside the info window
      if (this.hoveredEducationItem && !this.isMouseInsideEducationInfoWindow) {
        this.hideTimeoutEducation = setTimeout(() => {
          this.hoveredEducationItem = null;
          this.hideTimeoutEducation = null;
        }, HIDE_DELAY);
      }
    }
  }


  /**
   * Helper to determine if a bar should be scaled visually.
   * @param item The ExperienceItem to check.
   */
  shouldScale(item: ExperienceItem): boolean {
    if (!this.instantHoverId) return false;

    // 1. Direct Hover
    if (this.instantHoverId === item.id) return true;

    // 2. Parent is Hovered -> Child (Overlay) Scales too
    return item.parentId === this.instantHoverId;
  }

  private resetStudyView(item: ExperienceItem): void {
    const academics = item.info.academicDetails;
    this.activeTab = 'overview';
    if (academics && !academics.skills.length) {
      this.activeTab = academics.phases.length ? 'journey' : 'thesis';
    }
    this.activeSkillIndex = 0;
    this.activePhaseIndex = 0;
  }

  /**
   * Sets the currently active tab.
   *
   * @param {('overview' | 'journey' | 'thesis')} tab - The name of the tab to set as active.
   * @return {void} Does not return a value.
   */
  setActiveTab(tab: 'overview' | 'journey' | 'thesis'): void {
    this.activeTab = tab;
  }


  /**
   * Sets the active skill by updating the activeSkillIndex property.
   *
   * @param {number} index - The index of the skill to set as active.
   * @return {void} This method does not return a value.
   */
  setActiveSkill(index: number): void {
    this.activeSkillIndex = index;
  }


  /**
   * Updates the active phase by setting the activePhaseIndex property to the specified index.
   *
   * @param {number} index - The index of the phase to be set as active.
   * @return {void} Does not return a value.
   */
  setActivePhase(index: number): void {
    this.activePhaseIndex = index;
  }
}

// --- Data ---
export const EXPERIENCES: ExperienceItem[] = [
  {
    id: 1,
    startYear: getYearFloat(13, 7, 2020),
    endYear: getYearFloat(7, 8, 2020, true),
    type: 'work',
    info: {
      title: 'Intern at SVS',
      description: 'First work experience as intern at an insurance company.',
      links: [{url: 'https://www.svs.at/', text: 'Company Website'}]
    }
  },
  {
    id: 2,
    startYear: getYearFloat(1, 7, 2021),
    endYear: getYearFloat(31, 7, 2021, true),
    type: 'work',
    info: {
      title: 'Intern at solvistas',
      description: 'Intern in HR, financial and secretarial division.',
      links: [{url: 'https://www.solvistas.com/', text: 'Company Website'}]
    }
  },
  {
    id: 3,
    startYear: getYearFloat(11, 7, 2022),
    endYear: getYearFloat(9, 9, 2022, true),
    type: 'work',
    info: {
      title: 'Software Development Intern at solvistas',
      description: 'Development of company intern working hours timekeeping system.',
      workShowcase: [
        {
          title: 'Intern working-hours timekeeping system',
          description: "Developed a system to record the company's interns' working hours."
        }
      ],
      links: [{url: 'https://www.solvistas.com/', text: 'Company Website'}]
    }
  },
  {
    id: 4,
    startYear: getYearFloat(3, 10, 2022),
    endYear: getYearFloat(30, 7, 2023),
    type: 'work',
    info: {
      title: 'Civil Service in a Kindergarden',
      description: 'Compulsory civil service in a kindergarden in Enns.'
    }
  },
  {
    id: 5,
    startYear: getYearFloat(8, 7, 2024),
    endYear: getYearFloat(19, 8, 2024),
    type: 'work',
    info: {
      title: 'Production Intern at BMW',
      description: 'Production intern at BMW Group Austria.',
      links: [{url: 'https://www.bmwgroup-werke.com/steyr/de.html', text: 'Company Website'}]
    }
  },
  {
    id: 6,
    startYear: getYearFloat(1, 1, 2018),
    endYear: getYearFloat(20, 6, 2022, true),
    type: 'education',
    info: {
      title: 'b[r]g Enns',
      description: 'Academic high school with a chosen scientific branch, focus on Informatics and voluntary partly tuition in English.',
      links: [{url: 'https://www.brgenns.ac.at/', text: 'School Website'}]
    }
  },
  {
    id: 7,
    startYear: getYearFloat(2, 10, 2023),
    endYear: getYearFloat(30, 6, 2026, true),
    type: 'education',
    info: {
      title: 'BSc Informatics at TU Wien',
      description: 'Completed a Bachelor\'s degree with a focus on Artificial Intelligence and Machine Learning at TU Wien in summer 2026.',
      links: [{url: 'https://informatics.tuwien.ac.at/bachelor/informatics', text: 'Study Breakdown and Description'}],
      academicDetails: {
        thesisType: "Bachelor's Thesis",
        skills: [
          {
            name: 'Generative AI & LLMs',
            tools: [
              { name: 'Local LLMs', proficiency: 95 },
              { name: 'XAI Frameworks', proficiency: 95 },
              { name: 'Quantization & Optimization', proficiency: 85 },
              { name: 'API Integration', proficiency: 90 },
              { name: 'Prompt Engineering', proficiency: 95 }
            ]
          },
          {
            name: 'Scientific Research',
            tools: [
              { name: 'Hybrid XAI Frameworks', proficiency: 95 },
              { name: 'HPC/GPU Clusters', proficiency: 85 },
              { name: 'Conducting and Evaluating User Studies', proficiency: 90 },
              { name: 'Academic Writing', proficiency: 95 }
            ]
          },
          {
            name: 'Applied Deep Learning',
            tools: [
              { name: 'PyTorch Ecosystem', proficiency: 90 },
              { name: 'TensorFlow', proficiency: 75 },
              { name: 'Computer Vision', proficiency: 85 },
              { name: 'Audio Processing (Wav2Vec2)', proficiency: 80 }
            ]
          },
          {
            name: 'Full Stack Engineering',
            tools: [
              { name: 'Angular & TypeScript', proficiency: 90 },
              { name: 'Python', proficiency: 95 },
              { name: 'Java', proficiency: 85 },
              { name: 'Docker & Containerization', proficiency: 70 },
              { name: 'SCSS / UI Design', proficiency: 85 }
            ]
          }
        ],
        phases: [
          {
            title: 'Foundations & Mathematics',
            courses: [
              'Programming I & II',
              'Algorithms & Data Structures',
              'Algebra & Discrete Mathematics',
              'Analysis, Statistics & Probability'
            ]
          },
          {
            title: 'Core Computer Science',
            courses: [
              'Software Engineering & Paradigms',
              'Database Systems',
              'Operating Systems',
              'Theoretical Computer Science',
              'Digital Systems Architecture'
            ]
          },
          {
            title: 'Logic & AI Foundations',
            courses: [
              'Introduction to Artificial Intelligence',
              'Logic & Reasoning in Computer Science',
              'Logic Programming & Constraints',
              'Human-centered AI'
            ]
          },
          {
            title: 'ML & Advanced Computing',
            courses: [
              'Machine Learning',
              'Deep Learning',
              'Information Retrieval',
              'Visual Computing & Visualization',
              'Scientific Research Methods'
            ]
          }
        ],
        thesis: {
          title: 'Beyond Passive Explainability',
          abstract: 'Implementing and Evaluating a Human-in-the-Loop AI Recruitment System.',
          grade: '1 "Excellent"',
          links: [
            // { url: '#', text: 'View Application' },
            // { url: '#', text: 'Download PDF' }
          ]
        }
      }
    }
  },

  {
    id: 8,
    startYear: getYearFloat(1, 7, 2026),
    endYear: getYearFloat(31, 8, 2026, true),
    type: 'work',
    info: {
      title: 'Summer Intern at Robert Bosch AG',
      description: 'Developing tools for safety and function development teams.',
      workShowcase: [
        {
          title: 'Fault Tree Analysis Tool',
          description: 'Python-based tool that automatically groups and assigns large fault tree analysis data and merges it with existing evaluated local or Sharepoint data. Reported efficiency gains: 10 to 12 hours of work reduced to about 5 minutes.'
        }
      ],
      referenceExcerpt: 'Mr. Redl completed all of his tasks with a very high degree of independence and sense of responsibility, always to our fullest satisfaction. In fulfilling his duties, he particularly distinguished himself through his very high level of initiative and flexibility.',
      referenceExcerptPlaceholder: true,
      links: [{url: 'https://www.bosch.at/unser-unternehmen/bosch-in-oesterreich', text: 'Company Website'}]
    }
  },
  {
    id: 9,
    startYear: getYearFloat(1, 10, 2026),
    endYear: getYearFloat(30, 6, 2029),
    type: 'work',
    info: {
      title: 'AI Intern at Robert Bosch AG',
      description: 'Developing tools for base software development and managing test stations.',
      workShowcase: [
        {
          title: 'Dataflow Analysis Tool',
          description: 'Python and JavaScript-based tool visualizing process dependencies of tasks on ECUs and suggesting CPU core load optimizations. Reported efficiency gains: Additional 30\% reduction in core load on an already manually optimized customer project.'
        }
      ],
      links: [{url: 'https://www.bosch.at/unser-unternehmen/bosch-in-oesterreich', text: 'Company Website'}]
    }
  },
  {
    id: 10,
    startYear: getYearFloat(5, 10, 2026),
    endYear: getYearFloat(30, 6, 2029),
    type: 'education',
    info: {
      title: 'MSc Logic and Artificial Intelligence at TU Wien',
      description: 'Currently pursuing a Master\'s degree in Logic and AI at TU Wien.',
      links: [{url: 'https://informatics.tuwien.ac.at/master/logic-and-artificial-intelligence', text: 'Study Breakdown'}],
      academicDetails: {
        thesisType: "Master's Thesis",
        skills: [
          // Different MSc level skills here
        ],
        phases: [
           // MSc curriculum phases
          {
            title: 'Foundations & Mathematics',
            courses: [
              'Algorithmics',
              'Logic and Computability',
              'Discrete Mathematics'
            ]
          },
        ],
        thesis: {
          title: 'Upcoming Master Thesis',
          abstract: 'Topic TBD',
          links: []
        }
      }
    }
  },
  /*
  // Exchange Semester at Tokyo University
  {
    id: 11,
    startYear: getYearFloat(1, 3, 2029),
    endYear: getYearFloat(30, 6, 2029, true),
    type: 'education',
    isOverlay: true,
    parentId: 10,
    info: {
      title: 'Exchange semester at Tokyo University',
      description: 'Writing Master's Thesis in Tokyo, Japan.',
      links: [{url: '', text: 'University website'}]
    }
  }
  */
];
