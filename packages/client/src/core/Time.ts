export class Time {
  private lastTimestamp = 0;
  private elapsedSeconds = 0;
  private deltaSeconds = 0;

  get delta(): number {
    return this.deltaSeconds;
  }

  get elapsed(): number {
    return this.elapsedSeconds;
  }

  reset(now: number): void {
    this.lastTimestamp = now;
    this.deltaSeconds = 0;
    this.elapsedSeconds = 0;
  }

  tick(now: number): number {
    if (this.lastTimestamp === 0) {
      this.lastTimestamp = now;
      return 0;
    }

    const rawDelta = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    this.deltaSeconds = Math.min(rawDelta, 0.1);
    this.elapsedSeconds += this.deltaSeconds;
    return this.deltaSeconds;
  }
}
