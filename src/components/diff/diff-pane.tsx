'use client';

import { Check, Copy, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { readTextFile } from '@/lib/read-file';
import { cn } from '@/lib/utils';

export interface DiffPaneProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

/**
 * One side of the comparison: type, paste, or drop a file.
 *
 * This replaces a separate FileUpload component whose two rendering modes were
 * wired backwards — the tab captioned "drag and drop files" got an icon-only
 * button with no drop handlers, while the plain text tab got a full dropzone
 * wedged into its header. Dropping is now just another way to fill the pane,
 * so there is nothing to get backwards.
 */
export function DiffPane({ label, value, onChange, placeholder, className }: DiffPaneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaId = useId();
  const { toast } = useToast();

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange(await readTextFile(file));
      toast({ title: 'File loaded', description: file.name });
    } catch (error) {
      toast({
        title: 'Could not read file',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  const copy = async () => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {/* Drawn as a field header on the sheet: a small tracked label, the
          controls flush right, one hairline under the lot. */}
      <div className="flex items-center justify-between border border-b-0 border-rule px-2 py-1">
        <label htmlFor={textareaId} className="field-label">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => inputRef.current?.click()}
            className="gap-1.5 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            Browse
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={copy}
            disabled={!value}
            aria-label={`Copy ${label}`}
            className="h-8 w-8"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void loadFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          'relative flex-1 border border-rule bg-card transition-colors',
          isDragging && 'border-signal'
        )}
      >
        <textarea
          id={textareaId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder ?? 'Type, paste, or drop a file'}
          spellCheck={false}
          className="h-full w-full resize-none bg-transparent p-3 font-mono text-sm leading-[1.55] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        />
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/85 font-mono text-sm text-signal">
            Drop to load
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".txt,.md,.json,.js,.jsx,.ts,.tsx,.css,.html,.xml,.yaml,.yml,.py,.rb,.go,.rs,.java,.c,.h,.cpp,.sh,text/*"
        className="hidden"
        onChange={(e) => {
          void loadFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
