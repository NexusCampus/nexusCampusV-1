import { Module } from '@nestjs/common';
import { AiCopilotModule } from '../aicopilot/aicopilot.module.js';
import { RoadmapsController } from './roadmaps.controller.js';
import { RoadmapsService } from './roadmaps.service.js';

@Module({
  imports: [AiCopilotModule],
  controllers: [RoadmapsController],
  providers: [RoadmapsService],
})
export class RoadmapsModule {}
