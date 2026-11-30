import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import './styles.css';

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_PRODUCT_NAME || 'ClinicalVoice AI',
  description: 'A demonstration workspace for everyday clinical voice workflows.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
