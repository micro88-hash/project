import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AuthModule } from "../auth/auth.module";
import { User, UserSchema } from "../auth/schemas/user.schema";
import { ProgressController } from "./progress.controller";
import { ProgressService } from "./progress.service";
import { LearningProgress, LearningProgressSchema } from "./schemas/learning-progress.schema";

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: LearningProgress.name, schema: LearningProgressSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [ProgressController],
  providers: [ProgressService],
})
export class ProgressModule {}
