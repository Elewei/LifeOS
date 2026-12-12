import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { MonitorsService } from "./monitors.service";

const TICK_MS = 10 * 60 * 1000; // 每 10 分钟巡检一次到期项

@Injectable()
export class MonitorsScheduler {
  private readonly logger = new Logger(MonitorsScheduler.name);
  private running = false;

  constructor(private readonly monitors: MonitorsService) {}

  @Interval(TICK_MS)
  async tick(): Promise<void> {
    if (this.running) return; // 上轮没跑完就跳过
    this.running = true;
    try {
      const due = await this.monitors.dueItems();
      for (const { id } of due) {
        try {
          const { value, reused } = await this.monitors.fetchOnce(id);
          this.logger.log(`monitor #${id} fetched: ${value}${reused ? " (today already recorded)" : ""}`);
        } catch (e) {
          const message = e instanceof Error ? e.message : "采集失败";
          await this.monitors.markFetchError(id, message);
          this.logger.warn(`monitor #${id} fetch failed: ${message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
