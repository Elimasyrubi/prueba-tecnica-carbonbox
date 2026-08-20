'use client';

import Link from 'next/link';
import { CheckCircle2, Clock, Loader2, Upload, XCircle } from 'lucide-react';

import { ErrorState } from '@/shared/components/StateViews';
import { PageHeader } from '@/shared/components/PageHeader';
import { useUploadStats } from '@/features/document-processing/hooks/useUploadStats';

const CARDS = [
  { key: 'total', label: 'Total de cargas', icon: Upload, color: 'var(--foreground)' },
  { key: 'completed', label: 'Completadas', icon: CheckCircle2, color: 'var(--status-completed)' },
  { key: 'processing', label: 'En proceso', icon: Loader2, color: 'var(--status-processing)' },
  { key: 'failed', label: 'Fallidas', icon: XCircle, color: 'var(--status-failed)' },
] as const;

const DashboardPage = () => {
  const { data, isPending, isError, error, refetch } = useUploadStats();

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Resumen del procesamiento de archivos de datos de actividad."
        action={
          <Link
            href="/uploads/new"
            className="rounded-[var(--radius-control)] bg-[var(--primary)] px-3.5 py-2 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
          >
            Nueva carga
          </Link>
        }
      />

      {isError ? (
        <div className="card">
          <ErrorState message={error.message} onRetry={() => void refetch()} />
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CARDS.map((card) => {
              const Icon = card.icon;

              return (
                <article key={card.key} className="card p-5" data-testid={`stat-${card.key}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-[var(--muted-foreground)]">{card.label}</span>
                    <Icon className="size-4" style={{ color: card.color }} />
                  </div>
                  {isPending ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded bg-[var(--surface-elevated)]" />
                  ) : (
                    <p className="tabular mt-2 text-3xl font-semibold" style={{ color: card.color }}>
                      {data[card.key]}
                    </p>
                  )}
                </article>
              );
            })}
          </section>

          <section className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <Clock className="size-4 text-[var(--status-pending)]" />
              <div>
                <p className="text-sm font-medium">
                  {isPending ? '—' : data.pending} en cola esperando al worker
                </p>
                <p className="text-sm text-[var(--muted-foreground)]">
                  El worker consume la cola SQS y actualiza el estado automaticamente.
                </p>
              </div>
            </div>
            <Link
              href="/uploads"
              className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 text-sm transition-colors hover:bg-[var(--surface-elevated)]"
            >
              Ver todas las cargas
            </Link>
          </section>
        </>
      )}
    </>
  );
};

export default DashboardPage;
