import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { AnalyzeRequestDto } from './analysis.dto.js';
import {
  AnalysisService,
  type AnalyzeResponse,
} from './analysis.service.js';

@ApiTags('analysis')
@Controller('api/v1')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post('analyze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Run the financial intelligence workflow' })
  @ApiOkResponse({ description: 'Completed or partial financial analysis' })
  @ApiBadRequestResponse({ description: 'Invalid portfolio or constraints' })
  analyze(@Body() request: AnalyzeRequestDto): Promise<AnalyzeResponse> {
    return this.analysisService.analyze(request);
  }
}
