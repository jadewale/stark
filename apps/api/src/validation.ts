import type { ValidationPipeOptions } from '@nestjs/common';

/** The global ValidationPipe's options, shared with pipes that validate a body themselves. */
export const VALIDATION_OPTIONS: ValidationPipeOptions = { whitelist: true, forbidNonWhitelisted: true, transform: true };
