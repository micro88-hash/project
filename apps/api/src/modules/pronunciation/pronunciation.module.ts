import { Module } from "@nestjs/common";
import { PronunciationController } from "./pronunciation.controller";
@Module({ controllers: [PronunciationController] })
export class PronunciationModule {}
