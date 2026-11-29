import { Module } from "@nestjs/common";
import { OverviewController } from "./overview.controller";
import { MonitorsModule } from "../monitors/monitors.module";

@Module({ imports: [MonitorsModule], controllers: [OverviewController] })
export class OverviewModule {}
