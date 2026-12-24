'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import { FormControl } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FieldFrame, type FieldProps } from './field-frame';

export type SelectOption = { value: string; label: string };

type SelectFieldProps<T extends FieldValues, N extends FieldPath<T>> = FieldProps<T, N> & {
  options: readonly SelectOption[];
};

export function SelectField<T extends FieldValues, N extends FieldPath<T>>({
  options,
  placeholder = 'Select…',
  ...frame
}: SelectFieldProps<T, N>) {
  return (
    <FieldFrame {...frame}>
      {(field) => (
        <Select name={field.name} value={field.value ?? ''} onValueChange={field.onChange} disabled={field.disabled}>
          {/* The trigger is the focusable element, so it carries the label link and aria state. */}
          <FormControl>
            <SelectTrigger ref={field.ref} onBlur={field.onBlur} className="w-full">
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
          </FormControl>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FieldFrame>
  );
}
