import { compareTexts } from './compare.ts';
import type { CompareOptions } from './words.ts';

export interface WorkerRequest {
  id: number;
  a: string;
  b: string;
  options: CompareOptions;
}

self.addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  self.postMessage({ id: data.id, comparison: compareTexts(data.a, data.b, data.options) });
});
