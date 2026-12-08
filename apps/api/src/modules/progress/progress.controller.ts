import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
@ApiTags("progress")
@Controller("progress")
export class ProgressController {
  @Get()
  status() { return { status: "not_implemented" }; }
}
