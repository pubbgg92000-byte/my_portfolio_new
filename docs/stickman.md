# The stickman

A small stickman lives on the 2D pages. They stand on the real parts of the page, decide for themselves what to do and react to
the visitor. They are decoration: hidden from assistive technology, never take a click, and every page works the same without them.

## Files

| File | Job |
| --- | --- |
| `components/site/buddy/body.ts` | Skeleton, springs, two-bone inverse kinematics for arms and legs, face, scarf, things in the hands, drawing |
| `components/site/buddy/world.ts` | Reads the page: edges that carry weight, the free parts of each edge, and the way from one edge to another |
| `components/site/buddy/life.ts` | Feelings, decisions, behaviours, walking, jumping, climbing, the door, reactions to the visitor |
| `components/site/buddy/buddy.tsx` | React mount, loading after the page is ready, and the footer button |
| `tests/buddy.spec.ts` | Entry, never resting on words or controls, the footer button, reduced motion |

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
3. The page: pointer for a project, book for skills, envelope for contact.
4. Nobody has moved for 45 seconds: sleep. Any input wakes them.
5. Otherwise an everyday behaviours. Weights follow their feelings, and a recent one is unlikely to repeat.

Feelings (joy, surprise, curiosity, boredom, tiredness, nervousness, focus, confusion) fade with time. They change the face, the pace,
the posture and the weights above.

## Rules that keep the page usable

- An edge is free only where no words or controls are behind the standing figure. Jumps, climbs and falls may pass in front of words; they do not stop there.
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
