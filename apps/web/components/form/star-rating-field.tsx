'use client';

import type { FieldPath, FieldValues } from 'react-hook-form';
import { StarRating, type StarRatingSize } from '@/components/profile/star-rating';
import { FormControl } from '@/components/ui/form';
import { FieldFrame, type FieldProps } from './field-frame';

type StarRatingFieldProps<T extends FieldValues, N extends FieldPath<T>> = FieldProps<T, N> & {
  min?: number;
  max?: number;
  size?: StarRatingSize;
  disabled?: boolean;
};

export function StarRatingField<T extends FieldValues, N extends FieldPath<T>>({
  min,
  max,
  size = 'lg',
  disabled,
  label,
  ...frame
}: StarRatingFieldProps<T, N>) {
  return (
    <FieldFrame {...frame} label={label}>
      {(field) => (
        <FormControl>
          <StarRating
            value={typeof field.value === 'number' ? field.value : null}
            onChange={(stars) => field.onChange(stars)}
            min={min}
            max={max}
            size={size}
            disabled={disabled}
            ariaLabel={label}
          />
        </FormControl>
      )}
    </FieldFrame>
  );
}
