import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Form, SubmitButton, TextField, useZodForm } from '@/components/form';

const schema = z.object({ name: z.string().trim().min(2, 'Name is too short') });

function NameForm({ onSubmit }: { onSubmit: (v: z.output<typeof schema>) => void }) {
  const form = useZodForm(schema, { defaultValues: { name: '' } });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <TextField control={form.control} name="name" label="Team name" />
        <SubmitButton>Save</SubmitButton>
      </form>
    </Form>
  );
}

describe('TextField', () => {
  it('shows the zod error on the labelled input and blocks submit', async () => {
    const onSubmit = vi.fn();
    render(<NameForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('Team name'), 'A');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Name is too short')).toBeInTheDocument();
    expect(screen.getByLabelText('Team name')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the parsed value', async () => {
    const onSubmit = vi.fn();
    render(<NameForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('Team name'), '  Red Lions ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Red Lions' }, expect.anything()));
  });
});
