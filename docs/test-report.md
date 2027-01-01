# Test report: home page drive

1 January 2027, branch `feat/home-city-drive`, production build on one Mac.

![Six stops of the drive](screenshots/v4/drive.jpg)

Second pass: chapters, paper cards, entry, cuts, small pages.

| Check | Result |
| --- | --- |
| Type-check, build, lint | Pass, 0 errors |
| 2D and drive tests on the final build | 128 passed. The two tests that failed once on a busy machine led to a fix and then passed 32 times in a row |
| Full Playwright suite | 845 passed, 314 skipped by design, 1 failed: the guided tour under `/3d` read one eye height wrong while another program used the graphics chip. It passed three times in a row afterwards, and no file of `/3d` changed |
| axe: home, three case studies and five small pages at 390 and 1440 px | 0 violations |
| Lighthouse 13, phone | Performance 97, accessibility, best practices and SEO 100, LCP 1.8 s |
| Lighthouse 13, desktop | 100 in all four, LCP 0.5 s |
| Phone size at triple density with the processor slowed four times, 12 s | 60 frames a second, none over 33 ms |
| Desktop size at double density | Whole route in 22 s, five runs: 60 frames a second and no frame over 60 ms in four of them. The first run had one stall of a second, which did not come back |
| Files of `/3d` | Not edited |

Not tested: real phones, Safari and Firefox with the new scene, a screen reader, weak graphics chips. The frame rates come from
one fast Mac.

Third pass: 2D and drive tests 147 of 148 passed on a busy machine; the last one, and two others, then passed four times in a
row. axe 0 violations. Seven visits in a row keep the page at 620 DOM nodes (before: about 2,000 more with each visit). In
three profiled drives two had no frame over 45 ms; in the third the page sat idle while other programs used the processor.

First pass, commit `8a23328`: full suite 836 passed, 314 skipped by design, 0 failed; desktop and phone sizes averaged 56 to 60
frames a second. The report below is about the version before the drive.

# V4 test report, before the drive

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
