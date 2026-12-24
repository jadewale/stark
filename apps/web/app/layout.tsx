import type { Metadata } from 'next';
import './globals.css';
import { DevMockGate } from '@/components/dev-mock-gate';
import { QueryProvider } from '@/components/query/query-provider';
import { ThemeProvider } from '@/components/theme/theme-provider';
import { Toaster } from '@/components/ui/sonner';

export const metadata: Metadata = {
  title: {
    default: 'Stark',
    template: '%s · Stark',
  },
  description: 'Book your spot in upcoming football matches.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // next-themes sets the theme class on <html> before hydration.
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <DevMockGate />
          <QueryProvider>{children}</QueryProvider>
          <Toaster richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
