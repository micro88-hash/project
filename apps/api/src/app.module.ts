import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import configuration from "./config/configuration";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { CoursesModule } from "./modules/courses/courses.module";
import { EpisodesModule } from "./modules/episodes/episodes.module";
import { ProgressModule } from "./modules/progress/progress.module";
import { PronunciationModule } from "./modules/pronunciation/pronunciation.module";
import { HealthModule } from "./modules/health/health.module";
import { AiChatModule } from "./modules/ai-chat/ai-chat.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"], load: [configuration] }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>("mongodb.uri", "mongodb://127.0.0.1:3000/lolaDB"),
        serverSelectionTimeoutMS: 5000,
      }),
    }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    CoursesModule,
    EpisodesModule,
    ProgressModule,
    PronunciationModule,
    HealthModule,
    AiChatModule,
  ],
})
export class AppModule {}
