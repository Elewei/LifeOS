import { Global, Module } from "@nestjs/common";
import { ReportsController } from "./reports.controller";
import { MonitorsModule } from "../monitors/monitors.module";

@Global()
@Module({
  imports: [MonitorsModule],
  controllers: [ReportsController],
})
export class ReportsModule {}
