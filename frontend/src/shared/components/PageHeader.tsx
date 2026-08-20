import type { ReactNode } from 'react';

export const PageHeader = ({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) => (
  <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
    <div>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {description !== undefined && <p className="mt-1 text-sm text-[var(--muted-foreground)]">{description}</p>}
    </div>
    {action}
  </header>
);
