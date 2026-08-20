'use client';

import Link from 'next/link';
import { FileStack, LayoutDashboard, Upload } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { cn } from '@/shared/lib/cn';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/uploads', label: 'Cargas', icon: FileStack, exact: false },
  { href: '/uploads/new', label: 'Nueva carga', icon: Upload, exact: true },
];

export const Sidebar = () => {
  const pathname = usePathname();

  const isActive = (href: string, exact: boolean): boolean =>
    exact ? pathname === href : pathname.startsWith(href) && pathname !== '/uploads/new';

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] p-5 md:flex">
      <Link href="/" className="mb-8 flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-[var(--radius-control)] bg-[var(--primary)] text-sm font-bold text-[var(--primary-foreground)]">
          CB
        </span>
        <span className="text-sm font-semibold tracking-tight">Document Processing</span>
      </Link>

      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href, item.exact);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors',
                active
                  ? 'bg-[var(--surface-elevated)] text-[var(--foreground)]'
                  : 'text-[var(--muted-foreground)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]',
              )}
            >
              <Icon className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <p className="mt-auto text-xs leading-relaxed text-[var(--muted-foreground)]">
        Procesamiento asincrono de CSV
        <br />
        con SQS + S3 sobre LocalStack.
      </p>
    </aside>
  );
};
