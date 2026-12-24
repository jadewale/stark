'use client';

import type { ReactElement } from 'react';
import type { Control, ControllerRenderProps, FieldPath, FieldValues } from 'react-hook-form';
import {
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';

/** Props every field shares. `name` is checked against the form's values, so a typo is a type error. */
export type FieldProps<T extends FieldValues, N extends FieldPath<T> = FieldPath<T>> = {
  // Any output type: fields only see input values, and schemas may transform them on submit.
  control: Control<T, any, any>;
  name: N;
  label: string;
  description?: string;
  placeholder?: string;
};

type FieldFrameProps<T extends FieldValues, N extends FieldPath<T>> = FieldProps<T, N> & {
  /**
   * Renders the input. Wrap the focusable element in `<FormControl>` so it gets the label's id,
   * `aria-invalid` and `aria-describedby`.
   */
  children: (field: ControllerRenderProps<T, N>) => ReactElement;
};

export function FieldFrame<T extends FieldValues, N extends FieldPath<T>>({
  control,
  name,
  label,
  description,
  children,
}: FieldFrameProps<T, N>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          {children(field)}
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
