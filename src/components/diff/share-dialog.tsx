'use client';

import { Check, Copy, Link2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { MAX_SHARE_PAYLOAD, encodeSharePayload } from '@/lib/share-encoding';
import { useDiffStore } from '@/stores/diff-store';

export interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Share a comparison as a link.
 *
 * There is no backend, so the whole comparison is compressed into the URL.
 * Past a ceiling that is refused outright — the previous version warned about
 * long links and then produced one anyway, handing out something that would
 * silently fail when pasted.
 *
 * The "Share to Slack" and "Share via Email" buttons that used to sit here had
 * no click handlers at all and are gone.
 */
export function ShareDialog({ open, onOpenChange }: ShareDialogProps) {
  const [copied, setCopied] = useState(false);
  const { leftContent, rightContent, syntax, diffMode } = useDiffStore();

  const { toast } = useToast();

  // Only while open: this dialog stays mounted, and compressing both documents
  // on every keystroke is not free.
  const payload = useMemo(
    () =>
      open
        ? encodeSharePayload({ left: leftContent, right: rightContent, syntax, mode: diffMode })
        : '',
    [open, leftContent, rightContent, syntax, diffMode]
  );

  const tooLarge = payload.length > MAX_SHARE_PAYLOAD;
  const url =
    tooLarge || !payload
      ? ''
      : `${typeof window !== 'undefined' ? window.location.origin : ''}/diff?data=${payload}`;

  const handleOpenChange = (next: boolean) => {
    if (!next) setCopied(false);
    onOpenChange(next);
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    toast({ title: 'Link copied' });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this comparison</DialogTitle>
          <DialogDescription>
            The whole comparison is encoded in the link itself — nothing is uploaded.
          </DialogDescription>
        </DialogHeader>

        {tooLarge ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">This comparison is too large to share as a link.</p>
            <p className="mt-1 text-muted-foreground">
              Compressed it is {Math.round(payload.length / 1000)}kB, past the{' '}
              {Math.round(MAX_SHARE_PAYLOAD / 1000)}kB ceiling where links start being truncated by
              chat clients and issue trackers. Export it instead.
            </p>
          </div>
        ) : (
          <div className="space-y-2 py-2">
            <Label htmlFor="share-url">Link</Label>
            <div className="flex gap-2">
              <Input id="share-url" value={url} readOnly onFocus={(e) => e.target.select()} />
              <Button size="icon" onClick={copy} aria-label="Copy link">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Link2 className="h-3 w-3" />
              {payload.length.toLocaleString()} characters
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
