import { Module } from "@nestjs/common";
import { PrismaModule } from "./prisma/prisma.module";
import { OverviewModule } from "./modules/overview/overview.module";
import { TasksModule } from "./modules/tasks/tasks.module";
import { HabitsModule } from "./modules/habits/habits.module";
import { LedgerModule } from "./modules/ledger/ledger.module";
import { DiaryModule } from "./modules/diary/diary.module";
import { GoalsModule } from "./modules/goals/goals.module";

@Module({
  imports: [PrismaModule, OverviewModule, TasksModule, HabitsModule, LedgerModule, DiaryModule, GoalsModule],
})
export class AppModule {}
