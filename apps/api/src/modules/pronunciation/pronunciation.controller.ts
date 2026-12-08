import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
@ApiTags("pronunciation")
@Controller("pronunciation")
export class PronunciationController {
  @Get()
  status() { return { status: "not_implemented" }; }
}
