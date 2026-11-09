import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { StudyRoadmap } from '../aicopilot/aicopilot.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class RoadmapsService {
  constructor(private readonly prisma: PrismaService) {}

  async requireUser(userTagId: string) {
    const user = await this.prisma.user.findUnique({
      where: { userTagId },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findRoadmaps(userTagId: string) {
    return this.prisma.roadmap.findMany({
      where: { userId: userTagId },
      select: {
        id: true,
        title: true,
        goal: true,
        estimatedDuration: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findRoadmap(id: string, userTagId: string) {
    const roadmap = await this.prisma.roadmap.findFirst({
      where: { id, userId: userTagId },
    });
    if (!roadmap) throw new NotFoundException('Roadmap not found');
    return roadmap;
  }

  async createRoadmap(userTagId: string, goal: string, roadmap: StudyRoadmap) {
    return this.prisma.roadmap.create({
      data: {
        userId: userTagId,
        goal,
        title: roadmap.title,
        overview: roadmap.overview,
        estimatedDuration: roadmap.estimatedDuration,
        steps: roadmap.steps as Prisma.InputJsonValue,
      },
    });
  }

  async deleteRoadmap(id: string, userTagId: string) {
    const roadmap = await this.prisma.roadmap.findFirst({
      where: { id, userId: userTagId },
      select: { id: true },
    });
    if (!roadmap) throw new NotFoundException('Roadmap not found');

    await this.prisma.roadmap.delete({ where: { id: roadmap.id } });
    return { id };
  }
}
