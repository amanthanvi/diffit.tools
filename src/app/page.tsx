import type { Metadata } from 'next';

import HomeContent from '@/components/pages/home-content';

export const metadata: Metadata = {
  title: 'Diffit — Private text and code comparison',
  description:
    'Compare code and text in your browser. Nothing is uploaded, nothing is stored, no account needed.',
};

export default function Page() {
  return <HomeContent />;
}
