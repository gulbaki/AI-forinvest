import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

interface HttpResponse {
  status(code: number): HttpResponse;
  json(body: ApiErrorBody): unknown;
}

interface HttpRequest {
  url: string;
}

export function createApiErrorBody(
  exception: unknown,
  path: string,
  timestamp: string,
): ApiErrorBody {
  if (!(exception instanceof HttpException)) {
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Financial analysis failed unexpectedly.',
      path,
      timestamp,
    };
  }

  const statusCode = exception.getStatus();
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return {
      statusCode,
      error: exception.name,
      message: response,
      path,
      timestamp,
    };
  }

  const record = response as Record<string, unknown>;
  const message = record.message;
  const error = record.error;

  return {
    statusCode,
    error: typeof error === 'string' ? error : exception.name,
    message:
      typeof message === 'string' ||
      (Array.isArray(message) &&
        message.every((item): item is string => typeof item === 'string'))
        ? message
        : exception.message,
    path,
    timestamp,
  };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<HttpResponse>();
    const request = http.getRequest<HttpRequest>();
    const body = createApiErrorBody(
      exception,
      request.url,
      new Date().toISOString(),
    );

    if (body.statusCode >= 500) {
      this.logger.error({
        event: 'unhandled_http_exception',
        path: request.url,
        errorType:
          exception instanceof Error ? exception.name : typeof exception,
      });
    }

    response.status(body.statusCode).json(body);
  }
}
