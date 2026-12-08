import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { InjectConnection } from "@nestjs/mongoose";
import { Connection } from "mongoose";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get()
  async get() {
    const mongodb = this.connection.readyState === 1 ? "connected" : "disconnected";
    return { status: mongodb === "connected" ? "ok" : "degraded", timestamp: new Date().toISOString(), mongodb };
  }
}
