'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import { FormControl } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { FieldFrame, type FieldProps } from './field-frame';

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Jersey colour: a swatch that opens the native colour picker, plus a hex input.
 * The form value is the hex string; validate it in the schema, e.g. `z.string().regex(/^#[0-9a-f]{6}$/i)`.
 */
export function ColorField<T extends FieldValues, N extends FieldPath<T>>({
  placeholder = 'e.g. #1F9D55',
  label,
  ...frame
}: FieldProps<T, N>) {
  return (
    <FieldFrame label={label} {...frame}>
      {(field) => {
        const value: string = field.value ?? '';
        const valid = HEX.test(value);
        return (
          <div className="flex items-center gap-2">
            <label
              className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50"
              style={{
                background: valid
                  ? value
                  : 'repeating-conic-gradient(var(--muted) 0 25%, transparent 0 50%) 50% / 12px 12px',
              }}
            >
              <span className="sr-only">{label} picker</span>
              <input
                type="color"
                value={valid ? value.toLowerCase() : '#000000'}
                onChange={(e) => field.onChange(e.target.value)}
                onBlur={field.onBlur}
                disabled={field.disabled}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
            <FormControl>
              <Input
                {...field}
                value={value}
                placeholder={placeholder}
                spellCheck={false}
                autoComplete="off"
                maxLength={7}
                className="font-mono uppercase"
              />
            </FormControl>
          </div>
        );
      }}
    </FieldFrame>
  );
}
