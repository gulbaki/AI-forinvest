import type { Server } from 'node:http';

import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AnalysisController } from '../src/analysis/analysis.controller.js';
import { AnalysisService } from '../src/analysis/analysis.service.js';

describe('Analysis endpoint', () => {
  let app: INestApplication<Server>;
  const analyze = jest.fn().mockResolvedValue({
    requestId: 'request-1',
    durationMs: 12,
    status: 'completed',
    answer: 'Grounded answer.',
    citations: [],
    sources: [],
    warnings: [],
    decision: {},
    agentResults: {},
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AnalysisController],
      providers: [{ provide: AnalysisService, useValue: { analyze } }],
    }).compile();

    app = moduleRef.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns formatted JSON for the challenge request', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/analyze')
      .send({
        query: 'Optimize this portfolio',
        portfolio: [{ ticker: 'AAPL', shares: 100 }],
        constraints: {
          maxRisk: 'medium',
          minDividendYield: 2,
          sector: 'technology',
        },
      })
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          requestId: 'request-1',
          status: 'completed',
          answer: 'Grounded answer.',
        });
      });
  });

  it('rejects invalid holdings before orchestration', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/analyze')
      .send({
        query: 'Optimize this portfolio',
        portfolio: [{ ticker: 'aapl', shares: -1 }],
        constraints: {
          maxRisk: 'medium',
          minDividendYield: 2,
          sector: 'technology',
        },
      })
      .expect(400);
  });
});
