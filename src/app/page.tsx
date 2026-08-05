import type { Metadata } from 'next';

import DiffContent from '@/components/pages/diff-content';

export const metadata: Metadata = {
  title: 'diffit.tools | compare two versions of anything',
  description:
    'Paste, type or drop two files and see what changed. The comparison runs entirely in your browser.',
  alternates: { canonical: 'https://diffit.tools' },
};

/**
 * The tool is the site.
 *
 * There is no separate landing page. Someone arriving at a diff tool came to
 * compare two things, and making them read a pitch and click through to the
 * product first is a step that earns nothing. Everything that is not the tool
 * sits below it and is skippable.
 */
export default function Page() {
  return <DiffContent />;
}
