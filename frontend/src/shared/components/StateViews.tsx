import type { ReactNode } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';

export const EmptyState = ({ title, description, action }: { title: string; description: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
    <Inbox className="size-8 text-[var(--muted-foreground)]" />
    <div>
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">{description}</p>
    </div>
    {action}
  </div>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
    <AlertCircle className="size-8 text-[var(--status-failed)]" />
    <div>
      <p className="text-sm font-medium">Algo salio mal</p>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">{message}</p>
    </div>
    {onRetry !== undefined && (
      <button
        type="button"
        onClick={onRetry}
        className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 text-sm transition-colors hover:bg-[var(--surface-elevated)]"
      >
        Reintentar
      </button>
    )}
  </div>
);

export const TableSkeleton = ({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) => (
  <div className="divide-y divide-[var(--border)]">
    {Array.from({ length: rows }).map((_unused, rowIndex) => (
      <div key={rowIndex} className="flex gap-4 px-4 py-3.5">
        {Array.from({ length: columns }).map((_unusedColumn, columnIndex) => (
          <div
            key={columnIndex}
            className="h-4 flex-1 animate-pulse rounded bg-[var(--surface-elevated)]"
            style={{ animationDelay: `${(rowIndex * columns + columnIndex) * 40}ms` }}
          />
        ))}
      </div>
    ))}
  </div>
);
