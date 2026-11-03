CREATE TYPE "schedule"."ScheduleStatus" AS ENUM ('upcoming', 'now', 'finished');

ALTER TABLE "schedule"."Schedule"
ADD COLUMN "status" "schedule"."ScheduleStatus" NOT NULL DEFAULT 'upcoming';
