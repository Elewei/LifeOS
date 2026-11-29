import { Global, Module } from "@nestjs/common";
import { BackupController } from "./backup.controller";

@Global()
@Module({ controllers: [BackupController] })
export class BackupModule {}
