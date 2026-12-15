import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AuthModule } from "../auth/auth.module";
import { AiChatController } from "./ai-chat.controller";
import {
  AiChatMessage, AiChatMessageSchema, AiConversation, AiConversationSchema, AiGrammarMistake, AiGrammarMistakeSchema,
  AiLearnerProfile, AiLearnerProfileSchema, AiLearningDay, AiLearningDaySchema, AiMemory, AiMemorySchema,
  AiQuestionStat, AiQuestionStatSchema, AiScenarioStat, AiScenarioStatSchema, AiWord, AiWordSchema,
} from "./ai-chat.schemas";
import { AiChatService } from "./ai-chat.service";
import { ChatContentService } from "./content.service";
import { EngineService } from "./engine.service";

/** Offline AI conversation practice, powered by the LolaSpeak engine (packages/lola-engine). */
@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: AiConversation.name, schema: AiConversationSchema },
      { name: AiChatMessage.name, schema: AiChatMessageSchema },
      { name: AiLearnerProfile.name, schema: AiLearnerProfileSchema },
      { name: AiMemory.name, schema: AiMemorySchema },
      { name: AiWord.name, schema: AiWordSchema },
      { name: AiGrammarMistake.name, schema: AiGrammarMistakeSchema },
      { name: AiQuestionStat.name, schema: AiQuestionStatSchema },
      { name: AiScenarioStat.name, schema: AiScenarioStatSchema },
      { name: AiLearningDay.name, schema: AiLearningDaySchema },
    ]),
  ],
  controllers: [AiChatController],
  providers: [EngineService, ChatContentService, AiChatService],
})
export class AiChatModule {}
