/** Input latch only. Speed, heading, terrain and collisions stay with the player. */
export class AutoMove {
  active = false;
  private last = "";
  private at = -Infinity;
  private x = 0;
  private y = 0;

  reset() {
    this.active = false;
    this.last = "";
  }

  /** Returns true for a start or stop, so a stopping tap never sets a ground target. */
  press(source: "KeyW" | "ArrowUp" | "mouse" | "touch", time: number, x = 0, y = 0) {
    if (this.active) {
      this.reset();
      return true;
    }
    const radius = source === "touch" ? 28 : 10;
    if (this.last === source && time >= this.at && time - this.at <= 330 &&
        Math.hypot(x - this.x, y - this.y) <= radius) {
      this.last = "";
      this.active = true;
      return true;
    }
    this.last = source;
    this.at = time;
    this.x = x;
    this.y = y;
    return false;
  }
}
