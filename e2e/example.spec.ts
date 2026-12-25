import { expect, test } from '@playwright/test';

test('has title', async ({ page }) => {
  await page.goto('/');

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/Michael Josef Redl/);
});

test.describe('Desktop sections', () => {
  test.use({ deviceScaleFactor: 1.25, viewport: { width: 1536, height: 824 } });

  test('shows documented work highlights in the desktop hover window', async ({ page }) => {
    await page.goto('/');
    await page.locator('.bars .bar-wrapper.work').nth(2).hover();

    const window = page.locator('.info-window.work');
    await expect(window).toContainText('Software Development Intern at solvistas');
    await expect(window).toContainText('Selected work');
    await expect(window).toContainText('Intern working-hours timekeeping system');
    await expect(window).toContainText("record the company's interns' working hours");
  });

  test('labels Bosch reference copy as a replaceable placeholder', async ({ page }) => {
    await page.goto('/');
    const window = page.locator('.info-window.work');
    for (const [barIndex, role, project] of [
      [5, 'Summer Intern at Robert Bosch AG', 'Test report comparison'],
      [6, 'AI Intern at Robert Bosch AG', 'AI-assisted log review']
    ] as const) {
      await page.locator('.bars .bar-wrapper.work').nth(barIndex).hover();
      await expect(window).toContainText(role);
      await expect(window.locator('.work-showcase h4')).toHaveText(project);
      const reference = window.locator('.work-reference');
      await expect(reference.locator('summary')).toContainText('Preview placeholder');
      await reference.locator('summary').click();
      await expect(reference.locator('blockquote')).toContainText('PLACEHOLDER - Replace with an approved excerpt');
      await expect(reference.getByRole('link')).toHaveCount(0);
    }
  });

  test('keep content below the navigation and inside its own screen when resized', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.timeline-line')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    for (const [width, height] of [[1536, 824], [1280, 650], [1093, 614]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.locator('.section').evaluateAll(sections => {
        const nav = document.querySelector('.nav--right')!.getBoundingClientRect();
        const issues: string[] = [];
        if (document.querySelector('.nav--mid')!.getBoundingClientRect().right > nav.left) {
          issues.push('overlapping navigation');
        }
        for (const section of sections) {
          const panel = section.getBoundingClientRect();
          if (Math.abs(panel.height - window.innerHeight) > 1 ||
              section.scrollHeight > section.clientHeight + 1 || section.scrollWidth > section.clientWidth + 1) {
            issues.push(`${section.id}: does not fit the viewport`);
          }
          const content = section.querySelectorAll(
            'h1, h2, .hero-sketch, .tile, .map-holder, .pub-card, .project-tile, .project-tile .project-content'
          );
          for (const element of content) {
            const box = element.getBoundingClientRect();
            if (box.top < panel.top + nav.bottom || box.bottom > panel.bottom + 1 ||
                element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1) {
              issues.push(`${section.id}: ${element.classList[0] || element.tagName}`);
            }
          }
        }
        return issues;
      }), { message: `Overflow at ${width}x${height}` }).toEqual([]);
    }
  });

  test('keeps the active section when zoom switches the scrolling layout', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Projects', exact: true }).click();
    const projects = page.locator('#projects');
    const distanceFromTop = () => projects.evaluate(el => Math.abs(el.getBoundingClientRect().top));
    await expect.poll(distanceFromTop).toBeLessThan(1);

    await page.setViewportSize({ width: 1024, height: 550 });
    await expect(page.locator('.m-about')).toBeVisible();
    await expect.poll(distanceFromTop).toBeLessThan(1);

    await page.setViewportSize({ width: 1280, height: 680 });
    await expect(page.locator('.timeline-line')).toBeVisible();
    await expect.poll(distanceFromTop).toBeLessThan(1);
  });

  test('scrolls the rest of a short section before advancing to the next one', async ({ page }) => {
    await page.setViewportSize({ width: 1097, height: 380 });
    await page.goto('/');
    await page.getByRole('link', { name: 'Research & Publications', exact: true }).click();
    const research = page.locator('#research');
    await expect(research).toBeInViewport({ ratio: 0.999 });

    await page.mouse.move(200, 180);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => research.evaluate(el =>
      el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop <= 1
    )).toBe(true);
    await expect(research).toBeInViewport({ ratio: 0.999 });

    await page.mouse.wheel(0, 100);
    await expect(page.locator('#projects')).toBeInViewport({ ratio: 0.999 });
  });
});

test.describe('Touch layouts', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('opens work highlights in an accessible mobile details dialog', async ({ page }) => {
    await page.goto('/');
    const work = page.locator('.m-tl__card').filter({ hasText: 'Software Development Intern at solvistas' });
    const trigger = work.getByRole('button', { name: 'Work details' });
    await trigger.tap();

    const details = page.getByRole('dialog', { name: 'Software Development Intern at solvistas' });
    await expect(details).toContainText('Selected work');
    await expect(details).toContainText('Intern working-hours timekeeping system');
    await expect(details.getByRole('link', { name: 'Company Website' })).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(details.getByText('Read reference excerpt')).toHaveCount(0);

    await details.getByRole('button', { name: 'Close details' }).tap();
    await expect(details).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('reads the Bosch reference placeholder in the mobile work dialog', async ({ page }) => {
    await page.goto('/');
    const work = page.locator('.m-tl__card').filter({ hasText: 'AI Intern at Robert Bosch AG' });
    const trigger = work.getByRole('button', { name: 'Work details' });
    await trigger.tap();

    const details = page.getByRole('dialog', { name: 'AI Intern at Robert Bosch AG' });
    const reference = details.locator('.work-reference');
    await reference.locator('summary').tap();
    await expect(reference.locator('blockquote')).toContainText('PLACEHOLDER - Replace with an approved excerpt');
    await expect(details.getByRole('link', { name: /request original document/i })).toHaveCount(0);
    await details.getByRole('button', { name: 'Close details' }).tap();
    await expect(trigger).toBeFocused();
  });

  test('keeps study selections across rotations and opens each degree on its first available tab', async ({ page }) => {
    await page.goto('/');
    const studyButton = (degree: string) => page.locator('.m-tl__card').filter({ hasText: degree })
      .getByRole('button', { name: 'Study details' });
    const bachelor = studyButton('BSc');
    await bachelor.tap();
    const details = page.getByRole('dialog', { name: /BSc/ });
    await details.getByRole('button', { name: 'Scientific Research' }).tap();
    await expect(details.locator('.proficiencies')).toContainText('Conducting and Evaluating User Studies');
    await expect(details.locator('.proficiencies')).toContainText('90%');

    await page.setViewportSize({ width: 844, height: 390 });
    await expect(details.getByRole('button', { name: 'Scientific Research' })).toHaveAttribute('aria-pressed', 'true');
    await details.getByRole('button', { name: 'Study Journey' }).tap();
    await details.getByRole('button', { name: 'Core Computer Science' }).tap();
    await expect(details).toContainText('Operating Systems');
    await details.getByRole('button', { name: "Bachelor's Thesis" }).tap();
    await expect(details).toContainText('Excellent');
    await details.getByRole('button', { name: 'Close details' }).tap();
    await expect(details).toBeHidden();
    await expect(bachelor).toBeFocused();
    await expect(bachelor).toBeInViewport();

    await studyButton('MSc').tap();
    const master = page.getByRole('dialog', { name: /MSc/ });
    await expect(master.getByRole('button', { name: /Skills/ })).toHaveCount(0);
    await expect(master).toContainText('Logic and Computability');
    await page.keyboard.press('Escape');
    await expect(master).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/no-scroll/);
  });

  test('keeps the current section in view when rotating a phone and back', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open menu' }).tap();
    await page.getByRole('link', { name: 'Education & Experience' }).tap();
    const heading = page.locator('#experience h2');
    await expect(heading).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator('.m-bar__label')).toHaveText('Experience');

    for (const [width, height] of [[568, 320], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await expect(heading).toBeInViewport({ ratio: 0.99 });
      await expect(page.locator('.m-bar__label')).toHaveText('Experience');
    }
  });

  test('shows navigation and contact links together on short landscape phones', async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open menu' }).tap();
    const menu = page.getByRole('dialog', { name: 'Site navigation' });
    await expect(menu.getByRole('link', { name: 'Start' })).toBeInViewport({ ratio: 0.99 });
    await expect(menu.getByRole('link', { name: 'GitHub' })).toBeInViewport({ ratio: 0.99 });
  });

  test('returns to the trip controls after rotating with the gallery open', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/assets/about/trips/**', route => route.fulfill({ status: 404 }));
    await page.goto('/');
    await page.locator('.m-trip').first().tap();
    await expect(page.getByText('Photo unavailable').first()).toBeVisible();

    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole('button', { name: 'Close photos' }).tap();
    await expect(page.locator('.m-trips')).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('button', { name: 'Open the map in full screen' })).toBeInViewport({ ratio: 0.99 });
  });

  test('fits a phone or tablet without horizontal clipping in either orientation', async ({ page }) => {
    await page.goto('/');
    await page.locator('.m-tl__card').filter({ hasText: 'BSc' }).getByRole('button', { name: 'Study details' }).tap();
    await page.evaluate(() => document.fonts.ready);

    for (const [width, height] of [[320, 568], [568, 320], [768, 1024], [1024, 768], [820, 1180], [1180, 820]]) {
      await page.setViewportSize({ width, height });
      await expect(page.locator('.m-degree')).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => page.evaluate(() => {
        const boxes = document.querySelectorAll(
          '.section, .m-bar, .m-tile, .pub-card, .m-project.is-active, .m-tl__card, ' +
          '.degree-card, .degree-tabs, .degree-pane, .degree-options button, .proficiencies'
        );
        return Array.from(boxes).filter(el => {
          const box = el.getBoundingClientRect();
          return box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1;
        }).map(el => el.className);
      }), { message: `Overflow at ${width}x${height}` }).toEqual([]);
      await expect(page.getByRole('button', { name: 'Close details' })).toBeInViewport({ ratio: 0.99 });
    }
  });
});
