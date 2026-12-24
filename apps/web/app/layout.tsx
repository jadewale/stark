import type { Metadata } from 'next';
import './globals.css';
import { DevMockGate } from '@/components/dev-mock-gate';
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
          {children}
          <Toaster richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
