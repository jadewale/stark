'use client';

import { toast } from 'sonner';
import { z } from 'zod';
import {
  ColorField,
  DateTimeField,
  EmailField,
  Form,
  NumberField,
  SelectField,
  SubmitButton,
  TextField,
  useZodForm,
} from '@/components/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

const FORMATS = [
  { value: '5', label: '5-a-side' },
  { value: '7', label: '7-a-side' },
  { value: '11', label: '11-a-side' },
] as const;

const schema = z.object({
  teamName: z.string().trim().min(2, 'Team name needs at least 2 characters'),
  captainEmail: z.email('Enter a valid email'),
  format: z.enum(['5', '7', '11'], { error: 'Pick a format' }),
  players: z
    .number({ error: 'Enter how many players' })
    .int('Whole players only')
    .min(5, 'At least 5 players')
    .max(22, 'At most 22 players'),
  kickoff: z.string().min(1, 'Pick a kick-off time').pipe(z.coerce.date()),
  jersey: z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a hex colour like #1F9D55'),
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function SampleForm() {
  const form = useZodForm(schema, {
    defaultValues: { teamName: '', captainEmail: '', players: undefined, kickoff: '', jersey: '' },
  });

  async function onSubmit(values: z.output<typeof schema>) {
    await wait(600); // long enough to see SubmitButton's pending state
    toast.success('Booking parsed', {
      description: <pre className="mt-1 text-xs whitespace-pre-wrap">{JSON.stringify(values, null, 2)}</pre>,
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Book a pitch</CardTitle>
        <CardDescription>Every field in the kit, validated by one zod schema.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-5">
            <TextField control={form.control} name="teamName" label="Team name" placeholder="e.g. Night Owls FC" />
            <EmailField
              control={form.control}
              name="captainEmail"
              label="Captain email"
              description="We send the booking confirmation here."
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField control={form.control} name="format" label="Format" options={FORMATS} />
              <NumberField control={form.control} name="players" label="Players" placeholder="e.g. 10" min={5} max={22} />
            </div>
            <DateTimeField control={form.control} name="kickoff" label="Kick-off" />
            <ColorField
              control={form.control}
              name="jersey"
              label="Jersey colour"
              description="Pick a swatch or type a hex value."
            />
            <Separator />
            <SubmitButton pendingLabel="Booking…">Book pitch</SubmitButton>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
