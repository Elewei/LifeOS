import { Global, Module } from "@nestjs/common";
import { BackupController, BackupService } from "./backup.controller";

@Global()
@Module({
  controllers: [BackupController],
  providers: [BackupService],
  exports: [BackupService],
})
export class BackupModule {}
