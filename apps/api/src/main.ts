import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  app.setGlobalPrefix("api");
  const port = Number(process.env.PORT ?? 8100);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`[lifeos-api] http://localhost:${port}/api`);
}

void bootstrap();
