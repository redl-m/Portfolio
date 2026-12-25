# Portfolio

## About

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 20.0.5.  
It was built to create a personal portfolio website displaying personal information like interests, projects and education & work experience.

## Getting Started

To run a local copy of the project, please follow the instructions below.

### Responsive layout

The site ships two layouts that share the same design language (round glass pills, accent dividers, gradient buttons):

- **Desktop** – full-screen sections with snap scrolling (wide screens with a mouse/trackpad). Spacing and card layouts adapt to the browser viewport after display scaling or zoom. If a section still needs more height, it scrolls to its edge before the next wheel gesture changes sections.
- **Mobile & tablet** – natural scrolling with a floating glass navigation pill, used for screens up to `1024px` wide and for all touch-first devices. Rotation keeps the current section in view. Short landscape screens use a compact navigation menu, and the map, gallery and study windows respect screen cutouts.

In Education & Work Experience, hover over a degree on desktop or tap **Study details** on the mobile timeline. Both use the same degree summary, skill ratings (where available), courses and thesis. The touch dialog keeps the selected tab and choices when rotated. Close it with the close button, a tap outside or Escape to return to the timeline entry.

The breakpoint is defined once in `src/scss/_tokens.scss` (`$mobile` / `$desktop` mixins) and mirrored by `MOBILE_MEDIA_QUERY` in `src/app/services/viewport.service.ts`. Shared mobile building blocks live in `src/mobile.scss`.

### Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

### Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

### Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

### Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

### Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

<!-- LICENSE -->
## License

Distributed under CC-0. See `LICENSE.txt` for more information.


<!-- CONTACT -->
## Contact

Michael Redl - [Personal Website](https://michaeljosefredl.at) - [@redl_m](https://www.instagram.com/redl__m/) - michael.redl14042004@gmail.com

Project Link: [https://github.com/redl-m/Portfolio]((https://github.com/redl-m/Portfolio))
