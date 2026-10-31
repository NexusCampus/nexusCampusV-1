import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ScheduleService {
  constructor(private readonly prisma: PrismaService) {}

  async create(createScheduleDto: CreateScheduleDto) {
    const taskName = createScheduleDto.name || createScheduleDto.title || 'Untitled Task';
    
    let taskDate: Date;
    try {
      taskDate = new Date(createScheduleDto.date);
      if (isNaN(taskDate.getTime())) {
        taskDate = new Date();
      }
    } catch {
      taskDate = new Date();
    }

    const schedule = await this.prisma.schedule.create({
      data: {
        name: taskName,
        description: createScheduleDto.description ?? '',
        date: taskDate,
        startTime: createScheduleDto.startTime,
        duration: createScheduleDto.duration,
        tag: createScheduleDto.tag ?? 'all',
        userId: createScheduleDto.userId ?? 'default-user',
      },
    });

    return {
      ...schedule,
      title: schedule.name,
      start_time: schedule.startTime,
      status: createScheduleDto.status ?? 'upcoming',
      badge_label:
        createScheduleDto.status === 'finished'
          ? 'Finished'
          : createScheduleDto.status === 'now'
          ? 'In Progress'
          : 'Upcoming',
    };
  }

  async findAll() {
    const items = await this.prisma.schedule.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return items.map((item) => ({
      ...item,
      title: item.name,
      start_time: item.startTime,
      status: 'upcoming',
      badge_label: 'Upcoming',
    }));
  }

  async findOne(id: string) {
    const item = await this.prisma.schedule.findUnique({
      where: { id },
    });
    if (!item) {
      throw new NotFoundException(`Schedule item with id "${id}" not found`);
    }
    return {
      ...item,
      title: item.name,
      start_time: item.startTime,
      status: 'upcoming',
      badge_label: 'Upcoming',
    };
  }

  async update(id: string, updateScheduleDto: UpdateScheduleDto) {
    const data: Record<string, any> = {};

    const name = updateScheduleDto.name || updateScheduleDto.title;
    if (name) data.name = name;
    if (updateScheduleDto.description !== undefined) data.description = updateScheduleDto.description;
    if (updateScheduleDto.date) {
      const parsedDate = new Date(updateScheduleDto.date);
      if (!isNaN(parsedDate.getTime())) {
        data.date = parsedDate;
      }
    }
    if (updateScheduleDto.startTime) data.startTime = updateScheduleDto.startTime;
    if (updateScheduleDto.duration) data.duration = updateScheduleDto.duration;
    if (updateScheduleDto.tag !== undefined) data.tag = updateScheduleDto.tag;
    if (updateScheduleDto.userId) data.userId = updateScheduleDto.userId;

    try {
      const item = await this.prisma.schedule.update({
        where: { id },
        data,
      });

      return {
        ...item,
        title: item.name,
        start_time: item.startTime,
        status: updateScheduleDto.status ?? 'upcoming',
        badge_label:
          updateScheduleDto.status === 'finished'
            ? 'Finished'
            : updateScheduleDto.status === 'now'
            ? 'In Progress'
            : 'Upcoming',
      };
    } catch (e: any) {
      if (e?.code === 'P2025') {
        throw new NotFoundException(`Schedule item with id "${id}" not found`);
      }
      throw e;
    }
  }

  async remove(id: string) {
    try {
      const item = await this.prisma.schedule.delete({
        where: { id },
      });
      return { success: true, id: item.id };
    } catch (e: any) {
      if (e?.code === 'P2025') {
        return { success: true, id, message: 'Item already removed' };
      }
      throw e;
    }
  }
}
