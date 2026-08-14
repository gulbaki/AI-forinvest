import { BadRequestException } from '@nestjs/common';

import { createApiErrorBody } from './api-exception.filter.js';

describe('createApiErrorBody', () => {
  it('preserves safe validation messages', () => {
    expect(
      createApiErrorBody(
        new BadRequestException(['ticker must be uppercase']),
        '/api/v1/analyze',
        '2026-08-14T12:00:00.000Z',
      ),
    ).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: ['ticker must be uppercase'],
      path: '/api/v1/analyze',
      timestamp: '2026-08-14T12:00:00.000Z',
    });
  });

  it('hides internal exception details', () => {
    expect(
      createApiErrorBody(
        new Error('secret upstream response'),
        '/api/v1/analyze',
        '2026-08-14T12:00:00.000Z',
      ),
    ).toMatchObject({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Financial analysis failed unexpectedly.',
    });
  });
});
