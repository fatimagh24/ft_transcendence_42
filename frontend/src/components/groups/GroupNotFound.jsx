import { Users } from 'lucide-react';
import EmptyState from '../common/EmptyState';

/** The page for a group id that does not exist (a stale link, a deleted group). */
export default function GroupNotFound({ onBack }) {
  return (
    <div className="min-h-[100dvh] bg-[var(--bg-page)] flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <EmptyState
          icon={Users}
          title="Group not found"
          description="This group does not exist or is no longer available."
          actionLabel="Go back"
          onAction={onBack}
        />
      </div>
    </div>
  );
}
