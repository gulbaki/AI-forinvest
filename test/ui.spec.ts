import type { Server } from 'node:http';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';

describe('Web UI', () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<INestApplication<Server>>();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves the single-page interface at the root path', async () => {
    const response = await request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('content-type', /text\/html/);

    expect(response.text).toContain('Financial Intelligence');
    expect(response.text).toContain('/api/v1/analyze');
  });
});
