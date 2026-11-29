import { Global, Module } from "@nestjs/common";
import { ProjectsController } from "./projects.controller";

@Global()
@Module({ controllers: [ProjectsController] })
export class ProjectsModule {}
