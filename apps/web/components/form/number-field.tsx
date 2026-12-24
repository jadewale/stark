'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import { FormControl } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { FieldFrame, type FieldProps } from './field-frame';

type NumberFieldProps<T extends FieldValues, N extends FieldPath<T>> = FieldProps<T, N> & {
  min?: number;
  max?: number;
  step?: number;
};

/** Stores a number, or `undefined` while the input is empty, so the zod schema decides what is required. */
export function NumberField<T extends FieldValues, N extends FieldPath<T>>({
  min,
  max,
  step,
  placeholder,
  ...frame
}: NumberFieldProps<T, N>) {
  return (
    <FieldFrame {...frame}>
      {(field) => (
        <FormControl>
          <Input
            {...field}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={step}
            placeholder={placeholder}
            value={field.value ?? ''}
            onChange={(e) => field.onChange(Number.isNaN(e.target.valueAsNumber) ? undefined : e.target.valueAsNumber)}
          />
        </FormControl>
      )}
    </FieldFrame>
  );
}
