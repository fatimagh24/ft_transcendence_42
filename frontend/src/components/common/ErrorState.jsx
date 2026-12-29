import { WifiOff, RotateCw } from 'lucide-react';
import EmptyState from './EmptyState';

/**
 * The single "could not load" state (GEN-16): message plus Retry. Same
 * primitive as EmptyState so it sits in the same slots — `variant="compact"`
 * inside a panel, the default card where a whole list failed.
 *
 * Props:
 *   error    - the rejection; its message is shown when it has one
 *   onRetry  - re-runs the load (useAsync's `retry`)
 *   title    - override the heading
 *   variant  - 'card' | 'compact', as EmptyState
 */
export default function ErrorState({ error, onRetry, title = 'Something went wrong', variant = 'card' }) {
  return (
    <EmptyState
      icon={WifiOff}
      title={title}
      description={error?.message || 'This could not be loaded.'}
      actionLabel="Retry"
      actionIcon={RotateCw}
      onAction={onRetry}
      variant={variant}
    />
  );
}
