import { Global, Module } from "@nestjs/common";
import { MilestonesController, ProjectsController } from "./projects.controller";

@Global()
@Module({ controllers: [ProjectsController, MilestonesController] })
export class ProjectsModule {}
