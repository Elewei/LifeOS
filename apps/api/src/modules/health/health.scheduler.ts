import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { HealthService } from "./health.service";

const TICK_MS = 30 * 60 * 1000; // 每 30 分钟看一眼；一天只自动采一次

@Injectable()
export class HealthScheduler {
  private readonly logger = new Logger(HealthScheduler.name);
  private running = false;

  constructor(private readonly health: HealthService) {}

  @Interval(TICK_MS)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      if (!(await this.health.dueToday())) return;
      const written = await this.health.fetchOnce();
      this.logger.log(`health auto-fetched: ${written} field(s)`);
    } catch (e) {
      const message = e instanceof Error ? e.message : "采集失败";
      await this.health.markFetchError(message);
      this.logger.warn(`health fetch failed: ${message}`);
    } finally {
      this.running = false;
    }
  }
}
