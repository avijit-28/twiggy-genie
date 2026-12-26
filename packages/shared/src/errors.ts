export const ERROR_CODES = [
  'ALLERGEN_BLOCKED',
  'DIET_BLOCKED',
  'RESTAURANT_CLOSED',
  'DIFFERENT_RESTAURANT',
  'OVER_BUDGET',
  'EMPTY_CART',
  'CONFIRMATION_INVALID',
  'CONFIRMATION_EXPIRED',
  'CONFIRMATION_USED',
  'CART_CHANGED',
  'HIGH_VALUE_CONFIRM_REQUIRED',
  'INSUFFICIENT_BALANCE',
  'NOT_CANCELLABLE',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'RATE_LIMITED',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly hint: string;
  readonly httpStatus: number;

  constructor(code: ErrorCode, message: string, hint: string, httpStatus = 400) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.hint = hint;
    this.httpStatus = httpStatus;
  }

  toJSON(): { code: ErrorCode; message: string; hint: string } {
    return {
      code: this.code,
      message: this.message,
      hint: this.hint,
    };
  }
}
