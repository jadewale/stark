import { notFound } from 'next/navigation';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { SampleForm } from './sample-form';

export const metadata = { title: 'Form kit · Stark dev' };

// Dev-only showcase of the form kit. Production builds serve a 404 here.
export default function DevFormsPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-widest text-primary uppercase">Dev only</p>
          <h1 className="text-2xl font-semibold">Form kit</h1>
        </div>
        <ThemeToggle />
      </header>
      <SampleForm />
    </main>
  );
}
