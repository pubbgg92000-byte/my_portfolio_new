# The stickman

A small stickman lives on the 2D pages. They stand on the real parts of the page, decide for themselves what to do and react to
the visitor. They are decoration: hidden from assistive technology, never take a click, and every page works the same without them.

## Files

| File | Job |
| --- | --- |
| `components/site/buddy/body.ts` | Skeleton, springs, two-bone inverse kinematics for arms and legs, face, scarf, things in the hands, drawing |
| `components/site/buddy/world.ts` | Reads the page: edges that carry weight, the free parts of each edge, and the way from one edge to another |
| `components/site/buddy/life.ts` | Feelings, decisions, behaviours, walking, jumping, climbing, the door, reactions to the visitor |
| `components/site/buddy/story.ts` | Everything they say, and what they remember in this tab |
| `components/site/buddy/buddy.tsx` | React mount, loading after the page is ready, and the footer button |
| `tests/buddy.spec.ts` | Entry, never resting on words or controls, speech, tools, the footer button, reduced motion |

## Why no library

| Option | Why not |
| --- | --- |
| Rive | Plays states drawn in its editor. It needs that file and a runtime, and it does not know where the page's cards are. |
| GSAP | Good at timelines. This character has no timeline: each move depends on where they stand and what the visitor does. |
| SVG skeleton | The same mathematics, but every limb becomes a page element that changes on every frame. |
| A 2D physics library | They need one falling curve, one pendulum and a five-point scarf. Together that is a few lines. |
| **Canvas 2D, own code** | Chosen. One small canvas moves over the page; the page itself is not laid out again. |

## How they decide

Each behaviour is a generator that runs a little per frame and can be stopped at any point. The order is:

1. The edge is gone: fall to the next one below.
2. The visitor: fast pointer, pointer close by, click or tap.
3. What the visitor just did, and the page: see the next two sections.
4. Nobody has moved for 45 seconds: sleep. Any input wakes them.
5. Otherwise an everyday behaviour or a tool. Weights follow their feelings, and a recent one is unlikely to repeat.

Feelings (joy, surprise, curiosity, boredom, tiredness, nervousness, focus, confusion) fade with time. They change the face, the pace,
the posture and the weights above.

## The story

They have come along on the drive and carry one letter. It belongs at Contact, at the end of the page. On the way they point at each part once
and say one thing about it: a remark per project, where the case study is, the lab, the newest repository on GitHub. At Contact they
put the letter down. It is empty, because the visitor writes it. After a case study they remember its name.

`story.ts` holds every line. Each one is said once per tab (`sessionStorage`, key `stickman-story`), except the answers below.
Lines state only what the page shows. Names and numbers are read from the page when they are said.

## What they answer

| Event on the page | Answer |
| --- | --- |
| Search or filter | The number of matches, the one title, or that nothing matches |
| Email copied | That it can be pasted now |
| A field of the contact form | Holds the envelope; points at a field with an error; says when the message is sent |
| A clip plays | Sits down with chai and watches until it stops |
| Window resized, tab opened again, edge gone, picture pulled | One short line |

## Tools

Pointer, book, envelope, rope, chai, laptop, magnifier, hammer, tape measure, brush, broom, camera and lantern. They say how
many pixels of the edge they really measured. Paint dries and disappears. The camera is a drawing and records nothing. The lantern is for the
dark parts of the page. All of them come out of the bag and go back in.

## Games

| Act | What happens |
| --- | --- |
| `bow` | A target on their own edge, three arrows: over it, on the rim, in the middle |
| `cowboy` | A hat, three tin cans and an orange toy gun that shoots corks |
| `rocket` | Boots with flames carry them to another edge |
| `trip` | They fall flat over nothing and get up again |

## Pushed and scrolled

| Visitor | Answer |
| --- | --- |
| Clicks or taps them | `knock`: they topple away from the pointer and fall to the next edge below. Every third time the boots light on the way down and bring them back. |
| Pushes them with the pointer | `shove`: they slide along; after about 120 pixels, or at the end of the free part, they go over |
| Scrolls fast | `surf`: knees bent, arms out. After a very fast ride they sit down and see stars. |
| Scrolls their edge off the screen | They fly along to an edge that is on screen. If there is none for 2.5 seconds, they leave. |

A greeting never interrupts these (`ROUGH` in `life.ts`).

## Scenes

They answer a project as soon as it is chosen: a remark, then a short scene (not the same one twice within 90 seconds), on the picture if its edge can be
reached and otherwise in front of it. On touch screens they introduce the projects whose pictures are on screen. The scenes: snow for SnowDesk, a microphone and floating words for OpenFlow,
headphones and a dance for Mivi, a statue for Sculpt Verse, a look over the edge for Forest Life, food for the animals, a slow drift
for Mood Clock, an interview pose for Interview Coach, a bowl that
changes colour with the brand for Meals, a card held to a reader for Staffly, four things in the air for NexaDesk, and a picture kept back
until there is a yes for StudioFlow. Pro Shoot, the Apex design system and the Apex admin panels use the camera, the
tape and the magnifier. `scene()` in `life.ts` maps a project slug to its scene, and the
slug also works as the name of an act in the console.

## Movement

Borrowed as ideas from the twelve principles of animation and from desktop pets. Nothing was copied.

- Anticipation: eyes first, then a small move the other way, then the step.
- Overlap: the head turns before the body; scarf, bag and hair follow.
- Moving hold: when they stand, the weight shifts between the legs and the eyes wander.
- Staging: for a line they turn to the thing, show it with the hand, speak, and then let go.

## Rules that keep the page usable

- Speech goes only where it hides no words, inside the window and below the header: above the head, beside it, or on the picture they stand on. If there is no room where they stand, they walk to
  a place that has it. If there is none on screen, they say nothing.

- An edge is free only where no words or controls are behind the standing figure. Jumps, climbs and falls may pass in front of words; they do not stop there.
- Only while they present a project, or when nothing else on screen carries them, they stand in front of the lower rim of its picture, like a
  speaker in front of a slide. Afterwards they leave the picture free.
- On the home page they wait until the drive is over. The first entry is always the door when there is room for one.
- When their part of the page leaves the screen they are gone, and come back in the new part.
- Landing, hauling and repairing move a picture by at most 9 pixels for a moment. Hauling waits until the visitor is still.
- They never come under `prefers-reduced-motion`. "Hide the stickman" in the footer is remembered in the browser.

## Adding a behaviour

Write a generator in `life.ts`, name it in `begin()` and give it a weight in `choose()`. Put anything that must be undone in `finally`.
To see one at once, in the browser console:

```js
document.querySelector(".buddy").dispatchEvent(new CustomEvent("act", { detail: "hang" }));
```
