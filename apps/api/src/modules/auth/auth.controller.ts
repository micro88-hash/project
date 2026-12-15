import { Body, Controller, Get, Headers, Patch, Post, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiTags } from "@nestjs/swagger";
import type { ServerResponse } from "node:http";
import { AuthService } from "./auth.service";
import { CompleteOnboardingDto, LoginDto, RegisterDto, SaveOnboardingProgressDto } from "./dto/auth.dto";
import { readSessionToken, SESSION_COOKIE } from "./session-cookie";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  private readonly sessionCookiePath: string;
  /** Older builds scoped the cookie to /auth only; it is expired whenever the cookie is set. */
  private readonly legacyCookiePath: string;
  private readonly secureCookie: boolean;

  constructor(
    private readonly authService: AuthService,
    config: ConfigService,
  ) {
    const apiPrefix = (config.get<string>("api.prefix") || "api/v1").replace(/^\/|\/$/g, "");
    // The whole API reads the session (auth, AI chat, ...).
    this.sessionCookiePath = `/${apiPrefix}`;
    this.legacyCookiePath = `/${apiPrefix}/auth`;
    this.secureCookie = config.get<string>("nodeEnv") === "production";
  }

  @Post("register")
  async register(@Body() body: RegisterDto, @Res({ passthrough: true }) response: ServerResponse) {
    const result = await this.authService.register(body);
    this.setSessionCookie(response, result.sessionToken);
    return { user: result.user, requiresOnboarding: result.requiresOnboarding };
  }

  @Post("login")
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) response: ServerResponse) {
    const result = await this.authService.login(body);
    this.setSessionCookie(response, result.sessionToken);
    return { user: result.user, requiresOnboarding: result.requiresOnboarding };
  }

  @Post("logout")
  async logout(
    @Headers("cookie") cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    await this.authService.logout(readSessionToken(cookieHeader));
    response.setHeader("Set-Cookie", [this.sessionCookie("", 0), this.sessionCookie("", 0, this.legacyCookiePath)]);
    return { status: "ok" };
  }

  @Get("me")
  async me(
    @Headers("cookie") cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    const token = readSessionToken(cookieHeader);
    const user = await this.authService.getCurrentUser(token);
    // Re-issue a valid session at the API-wide path (moves cookies set by older builds).
    if (token) this.setSessionCookie(response, token);
    return { user, requiresOnboarding: user.requiresOnboarding };
  }

  @Post("onboarding")
  async completeOnboarding(
    @Body() body: CompleteOnboardingDto,
    @Headers("cookie") cookieHeader: string | undefined,
  ) {
    const result = await this.authService.completeOnboarding(readSessionToken(cookieHeader), body);
    return { ...result, requiresOnboarding: result.user.requiresOnboarding };
  }

  @Patch("onboarding/progress")
  async saveOnboardingProgress(
    @Body() body: SaveOnboardingProgressDto,
    @Headers("cookie") cookieHeader: string | undefined,
  ) {
    const user = await this.authService.saveOnboardingProgress(readSessionToken(cookieHeader), body);
    return { user };
  }

  private setSessionCookie(response: ServerResponse, token: string) {
    response.setHeader("Set-Cookie", [this.sessionCookie(token, 60 * 60 * 24 * 7), this.sessionCookie("", 0, this.legacyCookiePath)]);
  }

  private sessionCookie(token: string, maxAge: number, path = this.sessionCookiePath) {
    const secure = this.secureCookie ? "; Secure" : "";
    return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${maxAge}${secure}`;
  }
}
