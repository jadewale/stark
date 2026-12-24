'use client';

import type { ComponentProps } from 'react';
import type { FieldPath, FieldValues } from 'react-hook-form';
import { FormControl } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { FieldFrame, type FieldProps } from './field-frame';

type TextFieldProps<T extends FieldValues, N extends FieldPath<T>> = FieldProps<T, N> & {
  type?: 'text' | 'email' | 'password' | 'tel' | 'url' | 'search';
  autoComplete?: ComponentProps<'input'>['autoComplete'];
};

export function TextField<T extends FieldValues, N extends FieldPath<T>>({
  type = 'text',
  autoComplete,
  placeholder,
  ...frame
}: TextFieldProps<T, N>) {
  return (
    <FieldFrame {...frame}>
      {(field) => (
        <FormControl>
          <Input
            {...field}
            value={field.value ?? ''}
            type={type}
            autoComplete={autoComplete}
            placeholder={placeholder}
          />
        </FormControl>
      )}
    </FieldFrame>
  );
}
