import type { Metadata } from 'next';

import DiffContent from '@/components/pages/diff-content';

export const metadata: Metadata = {
  title: 'Compare text and code — Diffit',
  description: 'Paste or drop two files to see a line-by-line diff. Runs entirely in your browser.',
};

export default function DiffPage() {
  return <DiffContent />;
}
