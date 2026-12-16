import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { ChatContentService } from "./content.service";
import type { EngineInfo, LearnerContext, SessionParams, SessionState, TurnResult } from "./engine.types";

const REQUEST_TIMEOUT_MS = 30_000;
const LOAD_TIMEOUT_MS = 120_000;

type Pending = { resolve: (line: string) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };

export type EnginePaths = { engineDir: string; binary: string; modelsDir: string; cacheDir: string };

/**
 * Runs the C++ conversation engine (packages/lola-engine) as a child process and talks to it
 * with one JSON line per request. The process starts with the API and is restarted on demand
 * if it exits. Requests are answered in order, so a FIFO of pending callers is enough.
 */
@Injectable()
export class EngineService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(EngineService.name);
  private child?: ChildProcessWithoutNullStreams;
  private loading?: Promise<EngineInfo>;
  private pending: Pending[] = [];
  private stderrTail = "";
  readonly paths: EnginePaths;

  constructor(config: ConfigService, private readonly content: ChatContentService) {
    const engineDir = resolve(config.get<string>("engine.dir") ?? "../../packages/lola-engine");
    const exe = process.platform === "win32" ? "lola_engine.exe" : "lola_engine";
    this.paths = {
      engineDir,
      binary: resolve(config.get<string>("engine.binary") || join(engineDir, "bin", `${process.platform}-${process.arch}`, exe)),
      modelsDir: join(engineDir, "models"),
      cacheDir: resolve(config.get<string>("storageRoot") ?? "../../storage", "engine-cache"),
    };
  }

  onApplicationBootstrap() {
    // Loading takes a few seconds (models + sentence vectors), so start it right away.
    this.ensureLoaded().catch((error: Error) => this.logger.warn(`AI chat engine unavailable: ${error.message}`));
  }

  onModuleDestroy() {
    this.stop();
  }

  info(): Promise<EngineInfo> {
    return this.ensureLoaded();
  }

  start(params: SessionParams, ctx: LearnerContext): Promise<TurnResult> {
    return this.call("start", { params, ctx });
  }

  respond(state: SessionState, text: string, ctx: LearnerContext): Promise<TurnResult> {
    return this.call("respond", { state, text, ctx });
  }

  private async call(command: "start" | "respond", body: unknown): Promise<TurnResult> {
    await this.ensureLoaded();
    const line = await this.request(`${command} ${JSON.stringify(body)}`, REQUEST_TIMEOUT_MS);
    const response = JSON.parse(line) as { result: TurnResult | null; error: string | null };
    if (!response.result) throw new ServiceUnavailableException(`AI chat engine error: ${response.error ?? "no result"}`);
    return response.result;
  }

  private ensureLoaded(): Promise<EngineInfo> {
    if (!this.loading) {
      this.loading = this.launch();
      this.loading.catch(() => { this.loading = undefined; });
    }
    return this.loading;
  }

  private async launch(): Promise<EngineInfo> {
    const { binary, modelsDir, cacheDir } = this.paths;
    // The content folder is written from MongoDB when the module starts.
    await this.content.ready();
    const contentDir = this.content.contentDir;
    if (!existsSync(binary)) {
      throw new ServiceUnavailableException(`AI chat engine is not built (${binary}). Run: pnpm build:engine`);
    }
    mkdirSync(cacheDir, { recursive: true });
    const child = spawn(binary, [], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.child = child;
    this.stderrTail = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => { this.stderrTail = (this.stderrTail + chunk).slice(-2000); });
    child.on("exit", (code, signal) => this.onExit(child, code, signal));
    child.on("error", (error) => this.onExit(child, null, null, error));
    createInterface({ input: child.stdout }).on("line", (line) => this.pending.shift()?.resolve(line));

    child.stdin.write(`${JSON.stringify({ contentDir, modelsDir, cacheDir, threads: 2 })}\n`);
    const ready = await this.awaitLine(LOAD_TIMEOUT_MS);
    if (!ready.startsWith("ready ")) throw new ServiceUnavailableException(`AI chat engine did not start: ${ready}`);
    const info = JSON.parse(ready.slice("ready ".length)) as EngineInfo;
    this.logger.log(
      `AI chat engine ready in ${info.loadMillis} ms (semantic model: ${info.semantic ? "on" : `off, ${info.semanticError}`}, `
      + `grammar model: ${info.grammarModel ?? `off, ${info.grammarError}`})`,
    );
    if (info.contentProblems.length) this.logger.warn(`Engine content problems: ${info.contentProblems.join("; ")}`);
    return info;
  }

  private request(line: string, timeoutMs: number): Promise<string> {
    if (!this.child) return Promise.reject(new ServiceUnavailableException("AI chat engine is not running"));
    const response = this.awaitLine(timeoutMs);
    this.child.stdin.write(`${line}\n`);
    return response;
  }

  private awaitLine(timeoutMs: number): Promise<string> {
    return new Promise((resolveLine, reject) => {
      const entry: Pending = {
        resolve: (line) => { clearTimeout(entry.timer); resolveLine(line); },
        reject: (error) => { clearTimeout(entry.timer); reject(error); },
        timer: setTimeout(() => {
          this.logger.error("AI chat engine timed out; restarting it");
          this.stop();
        }, timeoutMs),
      };
      this.pending.push(entry);
    });
  }

  private onExit(child: ChildProcessWithoutNullStreams, code: number | null, signal: NodeJS.Signals | null, error?: Error) {
    if (this.child !== child) return;
    this.child = undefined;
    this.loading = undefined;
    const reason = error?.message ?? `exit code ${code ?? signal}${this.stderrTail ? `: ${this.stderrTail.trim()}` : ""}`;
    this.logger.warn(`AI chat engine stopped (${reason})`);
    const failed = this.pending;
    this.pending = [];
    for (const entry of failed) entry.reject(new ServiceUnavailableException(`AI chat engine stopped (${reason})`));
  }

  private stop() {
    const child = this.child;
    if (!child) return;
    child.stdin.end("quit\n");
    setTimeout(() => { if (child.exitCode === null) child.kill(); }, 2000).unref();
    this.onExit(child, null, "SIGTERM");
  }
}
