import { expect, test } from "@playwright/test";
import { fleet, HOME_CAR, PORCH_CARS } from "../components/world/garage";
import { clearParked, syncParked, takeCar } from "../components/world/porch-cars";
import { newBody, STEP, stepDrive, worldFromLayout } from "../components/world/traffic-drive-physics";

// Pure logic: no browser, no WebGL.
test.skip(({ isMobile }) => !!isMobile, "logic only");
test.afterEach(() => { fleet.current = HOME_CAR; clearParked(); });

test("a car of the row stays in its bay when the visitor gets in, not pushed out by its own parked circles", () => {
  for (const c of PORCH_CARS) {
    fleet.current = HOME_CAR; syncParked();
    takeCar(c.id);
    const b = newBody(c.x, c.z, c.heading);
    for (let i = 0; i < 60; i++) stepDrive(b, { throttle: 0, steer: 0, handbrake: true }, STEP, worldFromLayout);
    expect(Math.hypot(b.x - c.x, b.z - c.z), c.id).toBeLessThan(.01);
    expect(b.heading, c.id).toBeCloseTo(c.heading, 5);
  }
});
