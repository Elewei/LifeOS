import { Global, Module } from "@nestjs/common";
import { LeadsController } from "./leads.controller";

@Global()
@Module({ controllers: [LeadsController] })
export class LeadsModule {}
