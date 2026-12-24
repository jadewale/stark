'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import { FormControl } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { FieldFrame, type FieldProps } from './field-frame';

/**
 * Native local date and time picker. The form value is the input's local string (`2026-12-24T19:30`);
 * parse it in the schema, e.g. `z.string().min(1).pipe(z.coerce.date())`.
 */
export function DateTimeField<T extends FieldValues, N extends FieldPath<T>>({ placeholder, ...frame }: FieldProps<T, N>) {
  return (
    <FieldFrame {...frame}>
      {(field) => (
        <FormControl>
          <Input {...field} type="datetime-local" placeholder={placeholder} value={field.value ?? ''} />
        </FormControl>
      )}
    </FieldFrame>
  );
}
