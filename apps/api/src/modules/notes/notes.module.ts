import { Global, Module } from "@nestjs/common";
import { NotesController } from "./notes.controller";

@Global()
@Module({ controllers: [NotesController] })
export class NotesModule {}
