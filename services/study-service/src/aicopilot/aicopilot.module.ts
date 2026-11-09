import { Module } from '@nestjs/common';
import { AiCopilotController } from './aicopilot.controller.js';
import { AiCopilotService } from './aicopilot.service.js';

@Module({
  controllers: [AiCopilotController],
  providers: [AiCopilotService],
  exports: [AiCopilotService],
})
export class AiCopilotModule {}