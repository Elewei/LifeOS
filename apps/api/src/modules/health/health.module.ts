import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { HealthScheduler } from "./health.scheduler";
import { HealthService } from "./health.service";

@Module({
  controllers: [HealthController],
  providers: [HealthService, HealthScheduler],
})
export class HealthModule {}
