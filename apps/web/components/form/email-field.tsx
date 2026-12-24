'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import type { FieldProps } from './field-frame';
import { TextField } from './text-field';

export function EmailField<T extends FieldValues, N extends FieldPath<T>>(props: FieldProps<T, N>) {
  return <TextField type="email" autoComplete="email" placeholder="you@example.com" {...props} />;
}
