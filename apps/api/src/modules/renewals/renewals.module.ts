import { Global, Module } from "@nestjs/common";
import { RenewalsController } from "./renewals.controller";

@Global()
@Module({ controllers: [RenewalsController] })
export class RenewalsModule {}
