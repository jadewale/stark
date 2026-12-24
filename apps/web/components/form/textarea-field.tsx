'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import { FormControl } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { FieldFrame, type FieldProps } from './field-frame';

type TextareaFieldProps<T extends FieldValues, N extends FieldPath<T>> = FieldProps<T, N> & {
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
};

export function TextareaField<T extends FieldValues, N extends FieldPath<T>>({
  rows = 3,
  maxLength,
  placeholder,
  disabled,
  ...frame
}: TextareaFieldProps<T, N>) {
  return (
    <FieldFrame {...frame}>
      {(field) => {
        const value = typeof field.value === 'string' ? field.value : '';
        return (
          <div className="space-y-1.5">
            <FormControl>
              <Textarea
                {...field}
                value={value}
                rows={rows}
                maxLength={maxLength}
                placeholder={placeholder}
                disabled={disabled}
              />
            </FormControl>
            {maxLength !== undefined && (
              <p className="text-right text-xs tabular-nums text-muted-foreground">
                {value.length} / {maxLength}
              </p>
            )}
          </div>
        );
      }}
    </FieldFrame>
  );
}
