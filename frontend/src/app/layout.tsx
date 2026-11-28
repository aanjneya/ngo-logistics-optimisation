import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AegisAid | Anticipatory logistics',
  description: 'Illustrative anticipatory aid planning for child nutrition NGOs.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
