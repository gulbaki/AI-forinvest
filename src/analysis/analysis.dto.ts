import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { MAX_PORTFOLIO_ASSETS } from '../portfolio/portfolio-optimizer.js';

export class PortfolioHoldingDto {
  @ApiProperty({ example: 'AAPL' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9.-]*$/)
  ticker!: string;

  @ApiProperty({ example: 100 })
  @IsNumber()
  @IsPositive()
  shares!: number;
}

export class PortfolioConstraintsDto {
  @ApiProperty({ enum: ['low', 'medium', 'high'], example: 'medium' })
  @IsEnum(['low', 'medium', 'high'])
  maxRisk!: 'low' | 'medium' | 'high';

  @ApiProperty({ example: 2 })
  @IsNumber()
  @Min(0)
  minDividendYield!: number;

  @ApiProperty({ example: 'technology' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  sector!: string;
}

export class AnalyzeRequestDto {
  @ApiProperty({ example: 'Optimize this portfolio' })
  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  query!: string;

  @ApiPropertyOptional({ type: [PortfolioHoldingDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PORTFOLIO_ASSETS)
  @ArrayUnique((holding: PortfolioHoldingDto) => holding.ticker)
  @ValidateNested({ each: true })
  @Type(() => PortfolioHoldingDto)
  portfolio?: PortfolioHoldingDto[];

  @ApiPropertyOptional({ type: PortfolioConstraintsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PortfolioConstraintsDto)
  constraints?: PortfolioConstraintsDto;
}
