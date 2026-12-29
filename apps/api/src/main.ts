import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useBodyParser("json", { limit: "8mb" }); // the first saving of a learner's progress
  app.setGlobalPrefix(process.env.API_PREFIX || "api/v1");
  app.enableCors({
    origin: (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
      .split(",").map((v) => v.trim()),
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const config = new DocumentBuilder()
    .setTitle("Lola Speak API")
    .setDescription("Local/offline REST API for Lola Speak")
    .setVersion("0.1")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("api/v1/docs", app, SwaggerModule.createDocument(app, config));

  const port = Number(process.env.API_PORT || 3001);
  await app.listen(port, "127.0.0.1");
  Logger.log(`Lola Speak API listening on http://127.0.0.1:${port}/api/v1`);
}

bootstrap();
