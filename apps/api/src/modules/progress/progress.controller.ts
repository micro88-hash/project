import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthService } from "../auth/auth.service";
import { readSessionToken } from "../auth/session-cookie";
import { ProgressService } from "./progress.service";

/** The learning progress of the signed-in learner. The apps keep it on the device too and send only what changed. */
@ApiTags("progress")
@Controller("progress")
export class ProgressController {
  constructor(
    private readonly authService: AuthService,
    private readonly progress: ProgressService,
  ) {}

  @Get()
  async load(@Headers("cookie") cookie: string | undefined, @Query("after") after?: string) {
    const { id } = await this.authService.getCurrentUser(readSessionToken(cookie));
    return this.progress.load(id, this.revision(after ?? 0));
  }

  @Post()
  @HttpCode(200)
  async save(@Headers("cookie") cookie: string | undefined, @Body() body: { base?: unknown; changes?: unknown }) {
    const { id } = await this.authService.getCurrentUser(readSessionToken(cookie));
    return this.progress.save(id, this.revision(body?.base), body?.changes);
  }

  private revision(value: unknown): number {
    const revision = Number(value);
    if (!Number.isSafeInteger(revision) || revision < 0) throw new BadRequestException("The revision is not valid.");
    return revision;
  }
}
