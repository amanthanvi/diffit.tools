// Primitives
export * from './components/badge';
export * from './components/button';
export * from './components/card';
export * from './components/checkbox';
export * from './components/dialog';
export * from './components/dropdown-menu';
export * from './components/input';
export * from './components/label';
export * from './components/radio-group';
export * from './components/scroll-area';
export * from './components/select';
export * from './components/separator';
export * from './components/slider';
export * from './components/switch';
export * from './components/tabs';
export * from './components/toast';
export * from './components/toaster';
export * from './components/toggle-group';

// Diff surface
export * from './components/command-palette';
export * from './components/diff-viewer';
export * from './components/diff-insights';
export * from './components/diff-filters';
export { EnhancedDiffViewer } from './components/enhanced-diff-viewer-simple';
export type { EnhancedDiffViewerProps } from './components/enhanced-diff-viewer-simple';

// Hooks
export * from './hooks/use-toast';

// Utilities
export * from './lib/utils';

// Types
// DiffOptions and DEFAULT_OPTIONS already come through the diff-filters
// star export above; re-declaring them here is a duplicate export.
export type { DiffLine, DiffHunk, DiffInsights, FileStatus } from './types/diff';
