import type { Metadata } from 'next';

import DiffContent from '@/components/pages/diff-content';

export const metadata: Metadata = {
  title: 'diffit.tools — compare two versions of anything',
  description:
    'Paste, type or drop two files and see exactly what changed. Runs entirely in your browser: nothing is uploaded, no account, no limits.',
  // The tool now lives at the root. This route is kept because every share
  // link ever generated points at /diff?data=… and those must not break;
  // canonical sends search engines to the root rather than splitting rank
  // across two identical pages.
  alternates: { canonical: 'https://diffit.tools' },
  robots: { index: false, follow: true },
};

export default function DiffPage() {
  return <DiffContent />;
}
