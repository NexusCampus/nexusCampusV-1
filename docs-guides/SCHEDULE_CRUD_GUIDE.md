# NexusCampus Schedule Service: Full-Stack CRUD Guide & Reference

This guide provides a comprehensive walkthrough of the end-to-end CRUD implementation connecting **`hassan-service`** (NestJS + Prisma 7 + PostgreSQL) to the **Schedule Page** in the React frontend.

---

## 1. System Architecture Overview

```
+-------------------------------------------------------------------------+
|                              React Frontend                             |
|  - Pages: frontend/src/Pages/platform/schedulePage/schedule.tsx        |
|  - Modals: NewEventModal.tsx (Create), EditEventModal.tsx (Update)      |
|  - Views: ScheduleTaskList, ScheduleWeekGrid, ScheduleDayView           |
|  - API: frontend/src/api/platform/api.ts (ScheduleAPI)                  |
+-----------------------------------+-------------------------------------+
                                    | HTTP Requests (Port 3000)
                                    v
+-------------------------------------------------------------------------+
|                    NestJS Backend: services/hassan-service              |
|  - Controller: src/schedule/schedule.controller.ts                      |
|  - Service:    src/schedule/schedule.service.ts                         |
|  - DTOs:       src/schedule/dto/create-schedule.dto.ts                  |
|                src/schedule/dto/update-schedule.dto.ts                  |
|  - Prisma:     src/prisma/prisma.service.ts (@prisma/adapter-pg)        |
+-----------------------------------+-------------------------------------+
                                    | PostgreSQL Connection
                                    v
+-------------------------------------------------------------------------+
|                  PostgreSQL Database (Docker: db_container)             |
|  - Database: app                                                        |
|  - Schema:   schedule                                                   |
|  - Role:     schedule_user (password: schedule)                         |
|  - Table:    schedule."Schedule"                                        |
+-------------------------------------------------------------------------+
```

---

## 2. Database Layer & PostgreSQL Schema Isolation

### PostgreSQL Schema & Role Isolation
In NexusCampus, each microservice owns its own isolated PostgreSQL schema within the shared database `app`:
- **Owner Role (`migrator`)**: Owns schemas, executes migrations and DDL (`CREATE TABLE`).
- **Runtime Role (`schedule_user`)**: Restricted to DML (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) on the `schedule` schema only.

The initialization script (`shared/database/init/50-schedule.sh`):
```sql
CREATE ROLE schedule_user LOGIN PASSWORD 'schedule';
GRANT CONNECT ON DATABASE app TO schedule_user;
GRANT USAGE ON SCHEMA public TO schedule_user;

CREATE SCHEMA schedule AUTHORIZATION migrator;
GRANT USAGE ON SCHEMA schedule TO schedule_user;

ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA schedule
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO schedule_user;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA schedule
    GRANT USAGE, SELECT ON SEQUENCES TO schedule_user;
```

### Prisma Schema (`prisma/schema/schedule/schema.prisma`)
```prisma
datasource db {
    provider = "postgresql"
}

generator client {
    provider            = "prisma-client"
    output              = "../../../services/hassan-service/src/generated/prisma"
    moduleFormat        = "cjs"
    importFileExtension = "js"
}

model Schedule {
    id          String   @id @default(cuid())
    name        String
    description String?
    date        DateTime
    startTime   String
    duration    String
    tag         String?
    userId      String
    createdAt   DateTime @default(now())
    updatedAt   DateTime @updatedAt

    @@index([userId])
}
```

---

## 3. Backend Microservice (`services/hassan-service`)

### 3.1 Environment Configuration (`services/hassan-service/.env`)
Must connect with `schedule_user` to the `schedule` schema:
```env
DATABASE_URL="postgresql://schedule_user:schedule@localhost:5432/app?schema=schedule&connection_limit=5"
PORT=3000
```

### 3.2 Prisma 7 Service with Driver Adapter (`src/prisma/prisma.service.ts`)
Prisma 7 requires driver adapters (`@prisma/adapter-pg`). The adapter must be explicitly told which PostgreSQL schema to use (`{ schema: "schedule" }`):
```typescript
import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";

const PrismaClientBase = PrismaClient as unknown as {
  new (options?: any): Omit<PrismaClient, "$extends">;
};

@Injectable()
export class PrismaService
  extends PrismaClientBase
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is required to initialize Prisma");
    }

    const adapter = new PrismaPg(
      { connectionString },
      { schema: "schedule" },
    );

    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

### 3.3 Data Transfer Objects (DTOs)
`src/schedule/dto/create-schedule.dto.ts`:
```typescript
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
} from 'class-validator';

export class CreateScheduleDto {
  @IsString()
  @IsOptional()
  userId?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsNotEmpty()
  @IsDateString()
  date: string;

  @IsString()
  @IsNotEmpty()
  startTime: string;

  @IsString()
  @IsNotEmpty()
  duration: string;

  @IsString()
  @IsOptional()
  tag?: string;

  @IsString()
  @IsOptional()
  status?: string;
}
```

`src/schedule/dto/update-schedule.dto.ts`:
```typescript
import { PartialType } from '@nestjs/mapped-types';
import { CreateScheduleDto } from './create-schedule.dto.js';

export class UpdateScheduleDto extends PartialType(CreateScheduleDto) {}
```

### 3.4 Service Implementation (`src/schedule/schedule.service.ts`)
```typescript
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
      if (isNaN(taskDate.getTime())) taskDate = new Date();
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
    const item = await this.prisma.schedule.findUnique({ where: { id } });
    if (!item) throw new NotFoundException(`Schedule item with id "${id}" not found`);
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
      if (!isNaN(parsedDate.getTime())) data.date = parsedDate;
    }
    if (updateScheduleDto.startTime) data.startTime = updateScheduleDto.startTime;
    if (updateScheduleDto.duration) data.duration = updateScheduleDto.duration;
    if (updateScheduleDto.tag !== undefined) data.tag = updateScheduleDto.tag;

    try {
      const item = await this.prisma.schedule.update({ where: { id }, data });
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
      const item = await this.prisma.schedule.delete({ where: { id } });
      return { success: true, id: item.id };
    } catch (e: any) {
      if (e?.code === 'P2025') {
        return { success: true, id, message: 'Item already removed' };
      }
      throw e;
    }
  }
}
```

### 3.5 Controller Implementation (`src/schedule/schedule.controller.ts`)
```typescript
import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { ScheduleService } from './schedule.service.js';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';

@Controller('schedule')
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Post()
  create(@Body() createScheduleDto: CreateScheduleDto) {
    return this.scheduleService.create(createScheduleDto);
  }

  @Get()
  async findAll() {
    return await this.scheduleService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.scheduleService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateScheduleDto: UpdateScheduleDto) {
    return this.scheduleService.update(id, updateScheduleDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.scheduleService.remove(id);
  }
}
```

---

## 4. Frontend Integration

### 4.1 Client API (`frontend/src/api/platform/api.ts`)
Removed mock seed fallbacks so the application directly relies on the backend database:
```typescript
const SCHEDULE_API_URL = ((import.meta.env.VITE_SCHEDULE_API_URL as string | undefined) ?? 'http://localhost:3000/schedule').replace(/\/$/, '');

export const ScheduleAPI = {
  getAll: async (tag?: string, status?: string): Promise<ScheduleItem[]> => {
    const query = new URLSearchParams();
    if (tag && tag !== 'all') query.append('tag', tag);
    if (status && status !== 'all') query.append('status', status);
    const qs = query.toString() ? `?${query.toString()}` : '';

    try {
      const res = await fetch(`${SCHEDULE_API_URL}${qs}`);
      if (res.ok) {
        const data = (await res.json()) as ScheduleItem[];
        if (Array.isArray(data)) {
          return data.filter((item) => {
            if (tag && tag !== 'all' && item.tag !== tag) return false;
            if (status && status !== 'all' && item.status !== status) return false;
            return true;
          });
        }
      }
    } catch (err) {
      console.error('Failed to fetch schedule from hassan-service:', err);
    }
    return [];
  },

  create: async (item: Partial<ScheduleItem>): Promise<ScheduleItem> => {
    const itemDate = item.date
      ? (item.date.includes('T') ? item.date : new Date(item.date).toISOString())
      : new Date().toISOString();

    const res = await fetch(`${SCHEDULE_API_URL}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: item.title || item.name || 'New Task',
        title: item.title || item.name || 'New Task',
        description: item.description || '',
        startTime: item.start_time || item.startTime || '10:00 AM',
        duration: item.duration || '60 Mins',
        status: item.status || 'upcoming',
        tag: item.tag || 'all',
        date: itemDate,
        badgeLabel: item.badge_label || item.badgeLabel || 'Upcoming',
        userId: 'default-user',
      }),
    });
    if (!res.ok) throw new Error(`Failed to save task: ${res.statusText}`);
    return await res.json();
  },

  update: async (id: string | number, item: Partial<ScheduleItem>): Promise<ScheduleItem> => {
    const res = await fetch(`${SCHEDULE_API_URL}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: item.title || item.name,
        title: item.title || item.name,
        description: item.description,
        startTime: item.start_time || item.startTime,
        duration: item.duration,
        status: item.status,
        tag: item.tag,
        date: item.date ? (item.date.includes('T') ? item.date : new Date(item.date).toISOString()) : undefined,
        badgeLabel: item.badge_label || item.badgeLabel,
      }),
    });
    if (!res.ok) throw new Error(`Failed to update task: ${res.statusText}`);
    return await res.json();
  },

  delete: async (id: string | number): Promise<{ success: boolean }> => {
    const res = await fetch(`${SCHEDULE_API_URL}/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`Failed to delete task: ${res.statusText}`);
    return await res.json();
  },
};
```

### 4.2 Update Flow & Edit Modal (`EditEventModal.tsx`)
Created a dedicated [EditEventModal.tsx](file:///home/hettahir/goinfre/nexusCampusV-1/frontend/src/Pages/platform/schedulePage/schedule/EditEventModal.tsx) component:
- Pre-fills all form values from the selected item (`title`, `description`, `date`, `startTime`, `duration`, `tag`, `status`).
- On submit, dispatches `onUpdate(item.id, updatedFields)`.
- Reusable edit buttons added to:
  - `ScheduleTaskList`
  - `ScheduleWeekGrid`
  - `ScheduleDayView`

---

## 5. Step-by-Step Instructions to Recreate This

1. **Configure Environment Variables**:
   Ensure `services/hassan-service/.env` contains:
   ```env
   DATABASE_URL="postgresql://schedule_user:schedule@localhost:5432/app?schema=schedule&connection_limit=5"
   PORT=3000
   ```
2. **Install Required Packages**:
   In `services/hassan-service`:
   ```bash
   npm install @prisma/client @prisma/adapter-pg pg class-validator class-transformer
   ```
3. **Generate Prisma Client**:
   From workspace root:
   ```bash
   SERVICE=schedule npx prisma generate --config prisma/prisma.config.ts
   ```
4. **Implement PrismaService**:
   Pass `{ schema: "schedule" }` to `PrismaPg` to ensure queries hit `schedule."Schedule"` instead of `public."Schedule"`.
5. **Implement CRUD in Service & Controller**:
   Use `id: string` in `@Param('id')` to handle CUID IDs properly.
6. **Connect the Frontend**:
   Set `SCHEDULE_API_URL` to `http://localhost:3000/schedule` in `frontend/src/api/platform/api.ts` and replace mock fallbacks with real API calls.
7. **Run Services**:
   ```bash
   # In services/hassan-service
   npm run start:dev

   # In frontend
   npm run dev
   ```

---

## 6. Official Resources & Documentation

- **NestJS Documentation**:
  - [NestJS Controllers](https://docs.nestjs.com/controllers)
  - [NestJS Providers & Services](https://docs.nestjs.com/providers)
  - [Validation & ValidationPipe](https://docs.nestjs.com/techniques/validation)
- **Prisma 7 & Driver Adapters**:
  - [Prisma Driver Adapters Overview](https://www.prisma.io/docs/orm/overview/databases/database-drivers)
  - [Prisma PostgreSQL Adapter (@prisma/adapter-pg)](https://www.prisma.io/docs/orm/overview/databases/postgresql)
  - [Prisma Client CRUD Queries](https://www.prisma.io/docs/orm/prisma-client/queries/crud)
- **PostgreSQL Multi-Tenancy & Schema Isolation**:
  - [PostgreSQL Schemas Documentation](https://www.postgresql.org/docs/current/ddl-schemas.html)
  - [PostgreSQL Default Privileges & Grants](https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html)
