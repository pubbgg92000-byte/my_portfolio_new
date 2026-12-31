// The dice of this visit. Whoever moves by chance mixes this number into the seed of its own, so that no two visits are alike.
// `/3d?seed=7` repeats one, to look at something again; outside a browser (the tests) it is 0 and the seeds stay as written.
const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("seed");
const VISIT = typeof window === "undefined" ? 0 : asked !== null ? (Number(asked) || 0) >>> 0 : Math.floor(Math.random() * 2 ** 32);
export const fresh = (seed: number) => (seed ^ VISIT) >>> 0;
