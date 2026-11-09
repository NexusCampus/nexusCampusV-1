import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { GenerateRoadmapDto } from '../dto/notes.dto.js';
import { AiCopilotService } from '../aicopilot/aicopilot.service.js';
import { RoadmapsService } from './roadmaps.service.js';

@Controller('roadmaps')
export class RoadmapsController {
  constructor(
    private readonly roadmapsService: RoadmapsService,
    private readonly aiCopilotService: AiCopilotService,
  ) {}

  @Get()
  async findRoadmaps(@Headers('x-user-tag') userTagId?: string) {
    const tag = this.requireUserTag(userTagId);
    await this.roadmapsService.requireUser(tag);
    return this.roadmapsService.findRoadmaps(tag);
  }

  @Get(':id')
  async findRoadmap(
    @Headers('x-user-tag') userTagId: string | undefined,
    @Param('id') id: string,
  ) {
    const tag = this.requireUserTag(userTagId);
    await this.roadmapsService.requireUser(tag);
    return this.roadmapsService.findRoadmap(id, tag);
  }

  @Post()
  async createRoadmap(
    @Headers('x-user-tag') userTagId: string | undefined,
    @Body() body: GenerateRoadmapDto,
  ) {
    const tag = this.requireUserTag(userTagId);
    await this.roadmapsService.requireUser(tag);
    const roadmap = await this.aiCopilotService.generateRoadmap(body);
    return this.roadmapsService.createRoadmap(tag, body.goal, roadmap);
  }

  @Delete(':id')
  async deleteRoadmap(
    @Headers('x-user-tag') userTagId: string | undefined,
    @Param('id') id: string,
  ) {
    const tag = this.requireUserTag(userTagId);
    await this.roadmapsService.requireUser(tag);
    return this.roadmapsService.deleteRoadmap(id, tag);
  }

  private requireUserTag(userTagId?: string): string {
    const tag = userTagId?.trim();
    if (!tag) {
      throw new UnauthorizedException('x-user-tag header is required');
    }
    return tag;
  }
}
