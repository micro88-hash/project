import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
@ApiTags("courses")
@Controller("courses")
export class CoursesController {
  @Get()
  status() { return { status: "not_implemented" }; }
}
