import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
@ApiTags("users")
@Controller("users")
export class UsersController {
  @Get()
  status() { return { status: "not_implemented" }; }
}
