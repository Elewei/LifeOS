import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { compression } from "./common/compression";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  app.setGlobalPrefix("api");
  // 响应压缩：brotli 优先，文本类响应才压，失败回退原始响应
  app.use(compression());
  const port = Number(process.env.PORT ?? 8100);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`[lifeos-api] http://localhost:${port}/api`);
}

void bootstrap();
