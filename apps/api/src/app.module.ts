import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { PrismaModule } from "./prisma/prisma.module";
import { OverviewModule } from "./modules/overview/overview.module";
import { TasksModule } from "./modules/tasks/tasks.module";
import { HabitsModule } from "./modules/habits/habits.module";
import { LedgerModule } from "./modules/ledger/ledger.module";
import { DiaryModule } from "./modules/diary/diary.module";
import { GoalsModule } from "./modules/goals/goals.module";
import { MonitorsModule } from "./modules/monitors/monitors.module";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    OverviewModule,
    TasksModule,
    HabitsModule,
    LedgerModule,
    DiaryModule,
    GoalsModule,
    MonitorsModule,
  ],
})
export class AppModule {}
