import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller()
export class UiController {
  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  ui(): Promise<string> {
    return readFile(resolve(process.cwd(), 'public', 'index.html'), 'utf8');
  }
}
