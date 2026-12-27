import { expect, test } from "@playwright/test";
import { DRY } from "../components/world/festive";
import { floorY, ROOMS } from "../components/world/mansion-rooms";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

// The roof test is plain comparisons, so the text the shaders use runs as it stands.
const dry = new Function("p", `return ${DRY}`) as (p: { x: number; y: number; z: number }) => boolean;

test("no rain or snow falls inside the house, and it does outside", () => {
  for (const room of ROOMS) {
    if (room.floor > 2) continue;
    const [x0, z0, x1, z1] = room.bounds;
    if (z1 > -6 || z0 < -50.4) continue; // balconies and terraces are open to the sky
    expect(dry({ x: (x0 + x1) / 2, y: floorY(room.floor) + 1.5, z: (z0 + z1) / 2 }), room.id).toBe(true);
  }
  for (const [x, y, z] of [[0, 1, 30], [0, 1, 100], [0, 1, 270], [-70, 1, -20], [70, 1, -20], [0, 1, -80], [0, 60, -20]]) expect(dry({ x, y, z }), `${x},${y},${z}`).toBe(false);
});
