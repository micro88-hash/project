import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
@ApiTags("episodes")
@Controller("episodes")
export class EpisodesController {
  @Get()
  status() { return { status: "not_implemented" }; }
}
