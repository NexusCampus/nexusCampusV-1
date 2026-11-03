import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BadRequestException } from '@nestjs/common';

/** Parse a time string like "10:00 AM" or "14:30" into total minutes since midnight. */
function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr) return null;
  const s = timeStr.trim().toUpperCase();
  // Matches "HH:MM AM/PM" or "HH:MM"
  const ampmMatch = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = parseInt(ampmMatch[2], 10);
    const period = ampmMatch[3];
    if (period === 'AM' && h === 12) h = 0;
    if (period === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  const plainMatch = s.match(/^(\d{1,2}):(\d{2})$/);
  if (plainMatch) {
    return parseInt(plainMatch[1], 10) * 60 + parseInt(plainMatch[2], 10);
  }
  return null;
}

/** Parse duration strings like "90 Mins", "60 min", "1h 30m", "90" into minutes. */
function parseDurationToMinutes(durStr: string): number | null {
  if (!durStr) return null;
  const s = durStr.trim().toLowerCase();
  // "90 mins" / "60 min" / "45 minutes"
  const minsOnly = s.match(/^(\d+)\s*(?:min|mins|minutes)$/);
  if (minsOnly) return parseInt(minsOnly[1], 10);
  // "1h 30m" / "2h"
  const hhmm = s.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$/);
  if (hhmm && (hhmm[1] || hhmm[2])) {
    return (parseInt(hhmm[1] || '0', 10) * 60) + parseInt(hhmm[2] || '0', 10);
  }
  // Plain number — treat as minutes
  const plain = s.match(/^(\d+)$/);
  if (plain) return parseInt(plain[1], 10);
  return null;
}

/** Format total minutes since midnight back to "HH:MM AM/PM". */
function minutesToTimeStr(mins: number): string {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

@Injectable()
export class ScheduleService {
  constructor(private readonly prisma: PrismaService) { }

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
    // ----create with old time-----
    const now_date = new Date();
    const now_time = parseTimeToMinutes(now_date.toISOString().split('T')[1]);
    const now_day = now_date.toISOString().split('T')[0];
    console.log("now_day " + now_date.toISOString().split('T')[0]);
    console.log("now_day_db " + createScheduleDto.date.split('T')[0]);
    if (now_date.toISOString().split('T')[0] > createScheduleDto.date.split('T')[0])
      console.log("this is true");
    // console.log("now_time " + now_time);
    // console.log("now_time_db " + createScheduleDto.startTime+":00");
    if (now_date.toISOString().split('T')[0] > createScheduleDto.date.split('T')[0]) {
      throw new ConflictException({
        message: `Time slot ${createScheduleDto.startTime} conflicts with an existing task starting at.`,
      });
    }

    //------------------------------

    // ── Time-conflict detection ───────────────────────────────────────────────
    const newStart = parseTimeToMinutes(createScheduleDto.startTime);
    const newDur = parseDurationToMinutes(createScheduleDto.duration);

    if (newStart !== null && newDur !== null) {
      const newEnd = newStart + newDur;

      // Fetch all tasks on the same calendar day
      const dayStart = new Date(taskDate);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

      const sameDayTasks = await this.prisma.schedule.findMany({
        where: {
          date: { gte: dayStart, lt: dayEnd },
          userId: createScheduleDto.userId ?? 'default-user',
        },
        orderBy: { startTime: 'asc' },
      });

      // Check for overlaps
      for (const existing of sameDayTasks) {
        const exStart = parseTimeToMinutes(existing.startTime);
        const exDur = parseDurationToMinutes(existing.duration);
        if (exStart === null || exDur === null) continue;
        const exEnd = exStart + exDur;

        const overlaps = newStart < exEnd && newEnd > exStart;
        if (overlaps) {
          // Find the next free slot: end of all overlapping tasks on that day
          let nextFreeMinute = exEnd;
          for (const t of sameDayTasks) {
            const tStart = parseTimeToMinutes(t.startTime);
            const tDur = parseDurationToMinutes(t.duration);
            if (tStart === null || tDur === null) continue;
            const tEnd = tStart + tDur;
            if (tStart < nextFreeMinute + newDur && tEnd > nextFreeMinute) {
              nextFreeMinute = tEnd;
            }
          }

          const conflictTime = minutesToTimeStr(exStart);
          const nextAvailable = minutesToTimeStr(nextFreeMinute);
          throw new ConflictException({
            message: `Time slot ${createScheduleDto.startTime} conflicts with an existing task starting at ${conflictTime}.`,
            nextAvailableTime: nextAvailable,
            conflictsWith: existing.name,
          });
        }
      }
    }
    // ─────────────────────────────────────────────────────────────────────────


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
