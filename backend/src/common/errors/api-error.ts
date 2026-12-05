import { HttpException, HttpStatus } from '@nestjs/common';

export type CanonicalErrorCode =
  | 'FORBIDDEN_BRANCH'
  | 'FORBIDDEN_ROLE'
  | 'UNAUTHORIZED_PICKUP'
  | 'STUDENT_NOT_LINKED'
  | 'FEATURE_DISABLED'
  | 'NOT_PAYER'
  | 'NOT_CHECKED_IN'
  | 'ALLERGEN_CONFLICT'
  | 'ROOM_NOT_ASSIGNED'
  | 'PAYMENT_DECLINED'
  | 'MEDIA_NOT_READY'
  | 'VALIDATION_ERROR'
  | 'DUPLICATE_EVENT'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export interface ApiErrorPayload {
  error: {
    code: CanonicalErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    code: CanonicalErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    const body: ApiErrorPayload = {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    };
    super(body, status);
  }
}
