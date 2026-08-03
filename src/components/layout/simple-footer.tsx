import { GithubIcon } from '@/components/icons/github';

/**
 * The title block.
 *
 * On a real drawing this sits in the bottom-right corner and states the sheet's
 * own facts in labelled fields — who drew it, at what scale, to which revision.
 * Here it carries the product's facts in the same form, and every field is
 * true of the code: there is no backend to upload to, no auth, no analytics.
 *
 * It replaces a three-column footer whose "Features" list advertised file
 * upload and a responsive design as though they were selling points.
 */

const FIELDS: { label: string; value: string }[] = [
  { label: 'Processing', value: 'In browser' },
  { label: 'Upload', value: 'None' },
  { label: 'Account', value: 'Not required' },
  { label: 'Analytics', value: 'None' },
  { label: 'Licence', value: 'MIT' },
];

export function SimpleFooter() {
  return (
    <footer className="border-t border-rule" data-print-hide>
      <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
        <div className="grid grid-cols-2 border-x border-rule sm:grid-cols-3 lg:grid-cols-6">
          {FIELDS.map((field) => (
            <div key={field.label} className="border-b border-r border-rule px-3 py-2.5">
              <div className="field-label">{field.label}</div>
              <div className="mt-1 font-mono text-xs">{field.value}</div>
            </div>
          ))}

          <div className="col-span-2 border-b border-r border-rule px-3 py-2.5 sm:col-span-3 lg:col-span-1">
            <div className="field-label">Source</div>
            <a
              href="https://github.com/amanthanvi/diffit.tools"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs underline decoration-rule underline-offset-4 transition-colors hover:decoration-signal"
            >
              <GithubIcon className="h-3 w-3" />
              GitHub
            </a>
          </div>
        </div>

        <p className="py-4 font-mono text-[0.625rem] tracking-wide text-muted-foreground">
          diffit.tools &mdash; every field above is a property of the code, not a promise.
        </p>
      </div>
    </footer>
  );
}
