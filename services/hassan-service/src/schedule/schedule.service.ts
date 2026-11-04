import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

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
    if (h < 1 || h > 12 || m > 59) return null;
    if (period === 'AM' && h === 12) h = 0;
    if (period === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  const plainMatch = s.match(/^(\d{1,2}):(\d{2})$/);
  if (plainMatch) {
    const h = parseInt(plainMatch[1], 10);
    const m = parseInt(plainMatch[2], 10);
    return h <= 23 && m <= 59 ? h * 60 + m : null;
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

    const taskDate = new Date(createScheduleDto.date);
    if (!Number.isFinite(taskDate.getTime())) throw new BadRequestException('A valid date is required.');

    // ── Time-conflict detection ───────────────────────────────────────────────
    const newStart = parseTimeToMinutes(createScheduleDto.startTime);
    const newDur = parseDurationToMinutes(createScheduleDto.duration);

    if (newStart === null || newDur === null || newDur < 1 || newDur > 1440 || newStart + newDur > 2880) {
      throw new BadRequestException('Use a valid time and a duration between 1 and 1440 minutes.');
    }

    if (newStart !== null && newDur !== null) {
      const newEnd = newStart + newDur;

      // Fetch all tasks on the same calendar day
      const dayStart = new Date(taskDate);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

      const sameDayTasks = await this.prisma.schedule.findMany({
        where: {
        date: { gte: new Date(dayStart.getTime() - 86400000), lt: dayEnd },
          userId: createScheduleDto.userId ?? 'default-user',
        },
      });

      // Check for overlaps
      for (const existing of sameDayTasks) {
        const exStart = parseTimeToMinutes(existing.startTime);
        const exDur = parseDurationToMinutes(existing.duration);
        if (exStart === null || exDur === null) continue;
        const dayOffset = Math.round((new Date(existing.date).setUTCHours(0,0,0,0) - dayStart.getTime()) / 60000);
        const existingStart = dayOffset + exStart;
        const exEnd = existingStart + exDur;

        const overlaps = newStart < exEnd && newEnd > existingStart;
        if (overlaps) {
          // Find the next free slot: end of all overlapping tasks on that day
          let nextFreeMinute = exEnd;
          const ordered = sameDayTasks.map(t => ({ task: t, start: parseTimeToMinutes(t.startTime), duration: parseDurationToMinutes(t.duration) })).filter(t => t.start !== null && t.duration !== null).map(t => ({...t, absoluteStart: Math.round((new Date(t.task.date).setUTCHours(0,0,0,0) - dayStart.getTime()) / 60000) + t.start!})).sort((a,b)=>a.absoluteStart-b.absoluteStart);
          for (const t of ordered) {
            const tEnd = t.absoluteStart + t.duration!;
            if (t.absoluteStart < nextFreeMinute + newDur && tEnd > nextFreeMinute) {
              nextFreeMinute = tEnd;
            }
          }

          const conflictTime = minutesToTimeStr(exStart);
          const nextDate = new Date(dayStart);
          nextDate.setUTCDate(nextDate.getUTCDate() + Math.floor(nextFreeMinute / 1440));
          const nextAvailable = minutesToTimeStr(nextFreeMinute % 1440);
          throw new ConflictException({
            message: `Time slot ${createScheduleDto.startTime} conflicts with an existing task starting at ${conflictTime}.`,
            nextAvailableTime: nextAvailable,
            nextAvailableDate: nextDate.toISOString().slice(0, 10),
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
        status: (createScheduleDto.status ?? 'upcoming') as 'upcoming' | 'now' | 'finished',
        tag: createScheduleDto.tag ?? 'all',
        userId: createScheduleDto.userId ?? 'default-user',
      },
    });

    return {
      ...schedule,
      title: schedule.name,
      start_time: schedule.startTime,
      status: schedule.status,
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
      status: item.status,
      badge_label: item.status === 'finished' ? 'Finished' : item.status === 'now' ? 'In Progress' : 'Upcoming',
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
      status: item.status,
      badge_label: item.status === 'finished' ? 'Finished' : item.status === 'now' ? 'In Progress' : 'Upcoming',
    };
  }

  async update(id: string, updateScheduleDto: UpdateScheduleDto) {
    const existing = await this.prisma.schedule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Schedule item with id "${id}" not found`);
    const data: Record<string, any> = {};

    const name = updateScheduleDto.name || updateScheduleDto.title;
    if (name) data.name = name;
    if (updateScheduleDto.description !== undefined) data.description = updateScheduleDto.description;
    if (updateScheduleDto.date !== undefined) {
      const parsedDate = new Date(updateScheduleDto.date);
      if (!Number.isFinite(parsedDate.getTime())) throw new BadRequestException('A valid date is required.');
      data.date = parsedDate;
    }
    if (updateScheduleDto.startTime) data.startTime = updateScheduleDto.startTime;
    if (updateScheduleDto.duration) data.duration = updateScheduleDto.duration;
    if (updateScheduleDto.tag !== undefined) data.tag = updateScheduleDto.tag;
    if (updateScheduleDto.status !== undefined) data.status = updateScheduleDto.status;
    const nextDate = data.date ?? existing.date;
    const nextStart = data.startTime ?? existing.startTime;
    const nextDuration = data.duration ?? existing.duration;
    const start = parseTimeToMinutes(nextStart);
    const duration = parseDurationToMinutes(nextDuration);
    if (start === null || duration === null || duration < 1 || duration > 1440 || start + duration > 2880) throw new BadRequestException('Use a valid time and a duration between 1 and 1440 minutes.');
    const nextDayStart = new Date(nextDate); nextDayStart.setUTCHours(0,0,0,0);
    const nextDayEnd = new Date(nextDayStart); nextDayEnd.setUTCDate(nextDayEnd.getUTCDate() + 1);
    const candidates = await this.prisma.schedule.findMany({ where: { userId: existing.userId, id: { not: id }, date: { gte: nextDayStart, lt: nextDayEnd } } });
    const collision = candidates.find(t => { const s = parseTimeToMinutes(t.startTime); const d = parseDurationToMinutes(t.duration); return s !== null && d !== null && start < s + d && start + duration > s; });
    if (collision) throw new ConflictException({ message: `Time slot ${nextStart} conflicts with ${collision.name}.`, conflictsWith: collision.name });

    try {
      const item = await this.prisma.schedule.update({
        where: { id },
        data,
      });

      return {
        ...item,
        title: item.name,
        start_time: item.startTime,
        status: item.status,
        badge_label:
          item.status === 'finished'
            ? 'Finished'
            : item.status === 'now'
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
