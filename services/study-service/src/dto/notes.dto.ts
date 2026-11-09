import { Transform, Type } from 'class-transformer';
import type { UIMessage } from 'ai';
import {
  IsArray,
  ArrayMaxSize,
  IsIn,
  IsNotEmpty,
  MaxLength,
  MinLength,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateNodeDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(['folder', 'note'])
  type!: 'folder' | 'note';

  @IsOptional()
  @IsString()
  parentId?: string | null;

  @IsOptional()
  @IsString()
  content?: string;
}

export class UpdateNodeDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  parentId?: string | null;

  @IsIn(['folder', 'note'])
  type!: 'folder' | 'note';
}

export class DeleteNodeQueryDto {
  @IsIn(['folder', 'note'])
  type!: 'folder' | 'note';
}

export class ContextNoteDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  content?: string;
}

export class AiCopilotDto {
  @IsOptional()
  @IsString()
  prompt?: string;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  messages?: UIMessage[];

  @IsOptional()
  @IsString()
  noteContent?: string;

  @IsOptional()
  @IsArray()
  @Type(() => ContextNoteDto)
  @ValidateNested({ each: true })
  contextNotes?: ContextNoteDto[];
}

export class RoadmapNoteDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @MaxLength(12000)
  content!: string;
}

export class GenerateRoadmapDto {
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  goal!: string;

  @IsArray()
  @ArrayMaxSize(10)
  @Type(() => RoadmapNoteDto)
  @ValidateNested({ each: true })
  notes!: RoadmapNoteDto[];
}
