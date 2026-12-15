import { Body, Controller, Get, Headers, Param, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsString, Matches, MaxLength, MinLength } from "class-validator";
import { AuthService } from "../auth/auth.service";
import { readSessionToken } from "../auth/session-cookie";
import { AiChatService } from "./ai-chat.service";

class StartConversationDto {
  @IsString()
  @Matches(/^[a-z_]+$/)
  topicId!: string;
}

class SendMessageDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  text!: string;
}

@ApiTags("ai-chat")
@Controller("ai-chat")
export class AiChatController {
  constructor(
    private readonly chat: AiChatService,
    private readonly auth: AuthService,
  ) {}

  /** Whether the engine is loaded, and which AI models it runs with. */
  @Get("status")
  async status(@Headers("cookie") cookie?: string) {
    await this.user(cookie);
    return this.chat.status();
  }

  @Get("topics")
  async topics(@Headers("cookie") cookie?: string) {
    return { topics: await this.chat.topics(await this.user(cookie)) };
  }

  @Get("conversations")
  async recent(@Headers("cookie") cookie?: string, @Query("limit") limit?: string) {
    const user = await this.user(cookie);
    return { conversations: await this.chat.recent(user, Math.min(Math.max(Number(limit) || 10, 1), 50)) };
  }

  @Post("conversations")
  async start(@Body() body: StartConversationDto, @Headers("cookie") cookie?: string) {
    return this.chat.start(await this.user(cookie), body.topicId);
  }

  @Get("conversations/:id")
  async get(@Param("id") id: string, @Headers("cookie") cookie?: string) {
    return this.chat.get(await this.user(cookie), id);
  }

  @Post("conversations/:id/messages")
  async send(@Param("id") id: string, @Body() body: SendMessageDto, @Headers("cookie") cookie?: string) {
    return this.chat.send(await this.user(cookie), id, body.text);
  }

  @Post("conversations/:id/end")
  async end(@Param("id") id: string, @Headers("cookie") cookie?: string) {
    return this.chat.end(await this.user(cookie), id);
  }

  private user(cookie?: string) {
    return this.auth.getCurrentUser(readSessionToken(cookie));
  }
}
