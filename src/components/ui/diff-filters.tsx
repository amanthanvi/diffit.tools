'use client';

import { RotateCcw } from 'lucide-react';

import { cn } from '../../lib/utils';

import { Button } from './button';
import { Label } from './label';
import { Slider } from './slider';
import { Switch } from './switch';

export interface DiffOptions {
  ignoreWhitespace: boolean;
  ignoreCase: boolean;
  /** Unchanged lines kept either side of a change before collapsing. */
  contextLines: number;
  showLineNumbers: boolean;
}

export const DEFAULT_OPTIONS: DiffOptions = {
  ignoreWhitespace: false,
  ignoreCase: false,
  contextLines: 3,
  showLineNumbers: true,
};

export interface DiffFiltersProps {
  options: DiffOptions;
  onOptionsChange: (updates: Partial<DiffOptions>) => void;
  onReset?: () => void;
  className?: string;
}

/**
 * The comparison options that actually reach the engine.
 *
 * An earlier version also offered "ignore comments" and a Myers/Patience/
 * Histogram algorithm picker. Neither was ever forwarded to the engine, and
 * the underlying library implements only Myers, so both are removed rather
 * than left as controls that change nothing. The context slider previously
 * existed only in a non-compact variant that was never rendered, which pinned
 * the value at 3.
 */
export function DiffFilters({ options, onOptionsChange, onReset, className }: DiffFiltersProps) {
  const toggle = (key: 'ignoreWhitespace' | 'ignoreCase' | 'showLineNumbers') => (value: boolean) =>
    onOptionsChange({ [key]: value });

  return (
    <div className={cn('flex flex-wrap items-center gap-x-6 gap-y-3 text-sm', className)}>
      <div className="flex items-center gap-2">
        <Switch
          id="ignore-whitespace"
          checked={options.ignoreWhitespace}
          onCheckedChange={toggle('ignoreWhitespace')}
        />
        <Label htmlFor="ignore-whitespace" className="cursor-pointer">
          Ignore whitespace
        </Label>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          id="ignore-case"
          checked={options.ignoreCase}
          onCheckedChange={toggle('ignoreCase')}
        />
        <Label htmlFor="ignore-case" className="cursor-pointer">
          Ignore case
        </Label>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          id="show-line-numbers"
          checked={options.showLineNumbers}
          onCheckedChange={toggle('showLineNumbers')}
        />
        <Label htmlFor="show-line-numbers" className="cursor-pointer">
          Line numbers
        </Label>
      </div>

      <div className="flex min-w-48 items-center gap-3">
        <Label htmlFor="context-lines" className="whitespace-nowrap">
          Context
        </Label>
        <Slider
          id="context-lines"
          min={0}
          max={10}
          step={1}
          value={[options.contextLines]}
          onValueChange={([value]) => onOptionsChange({ contextLines: value })}
          className="w-28"
        />
        <span className="w-4 tabular-nums text-muted-foreground">{options.contextLines}</span>
      </div>

      {onReset && (
        <Button variant="ghost" size="sm" onClick={onReset} className="ml-auto gap-1">
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
      )}
    </div>
  );
}
