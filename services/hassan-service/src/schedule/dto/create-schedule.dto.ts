import {
    IsString,
    IsNotEmpty,
    IsOptional,
    IsDateString,
    Matches,
} from 'class-validator';

export class CreateScheduleDto {
    @IsString()
    @IsNotEmpty()
    userId!: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsOptional()
    description?: string;

    @IsString()
    @IsNotEmpty()
    @IsDateString()
    date: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^(2[0-3]|[01]?[0-9]):([0-5]?[0-9]):([0-5]?[0-9])$/)
    startTime: string;

    @IsString()
    @IsNotEmpty()
    duration: string;

    @IsString()
    @IsOptional()
    tag?: string;
}
