# V4 test report

31 December 2026, branch `feat/portfolio-v4-engineering-in-motion`, production build on one Mac.

![Montage](screenshots/v4/montage.jpg)

| Check | Result |
| --- | --- |
| Type-check, build, world-motion check | Pass |
| Lint of the files changed for the live home page | 0 errors |
| Full Playwright suite, three parts side by side | 831 passed, 314 skipped by design, 5 failed |
| Those 5 | 2 looked for the old hero's class name, 1 pointed at a link while the page still moved: corrected. 2 ran out of time while the machine was busy and passed twice on their own |
| 2D, button and classic tests after the corrections | 138 passed |
| axe: home and three case studies at 390 and 1440 px | 0 violations |
| Sideways scroll and errors: 5 pages at 9 widths, 320 to 1920 px | None |
| Scrolling the live object, 1440 × 800 at double density, one Mac | Half of the frames within 16.7 ms, 99% within 18.7 ms, none over 33 ms. The same with the processor slowed four times |
| WebKit, the engine of Safari: desktop and iPhone 14 profile | Live object, stories, case study, Back and menu work, no errors |
| Files of `/3d` | Not edited |

The full suite was not run again after the corrections; the 138 tests were. Five reviewers then attacked the page and two
others tried to disprove them: 24 findings held. The proven code and layout problems were fixed.

| Lighthouse 13, local | Performance | Accessibility | LCP | CLS |
| --- | --- | --- | --- | --- |
| Home, phone | 99 | 100 | 2.3 s | 0 |
| Home, desktop | 100 | 100 | 0.6 s | 0 |
| Staffly, phone | 99 | 100 | 2.0 s | 0 |
| Contact, phone | 99 | 100 | 1.6 s | 0.022 |

Best practices and SEO were 100 on all four. The Staffly and Contact rows are from Lighthouse 12, before the live
object was added.

## Not tested

Real phones, Safari itself, Firefox (its test build does not start on this macOS), a screen reader, INP from real visitors, weak graphics chips, and sending a real contact message.
Phone results are emulated.

## Limits

- SnowDesk and OpenFlow have typographic covers. NexaDesk has a cover, not a workspace screenshot.
- The live object needs WebGL and a window of at least 861 × 560 px. Everyone else sees rendered pictures.
- The old robot frames and videos remain in `public/`, unused by the 2D pages.
