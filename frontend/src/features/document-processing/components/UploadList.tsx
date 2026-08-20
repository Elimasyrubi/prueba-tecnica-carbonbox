'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

import { EmptyState, ErrorState, TableSkeleton } from '@/shared/components/StateViews';
import { StatusBadge } from './StatusBadge';
import { UPLOADS_PAGE_SIZE, useUploads } from '../hooks/useUploads';

const formatDate = (value: string): string =>
  new Date(value).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' });

const formatRows = (processed: number | null, total: number | null): string => {
  if (processed === null && total === null) {
    return '—';
  }

  return `${processed ?? 0} / ${total ?? 0}`;
};

export const UploadList = ({ page, onPageChange }: { page: number; onPageChange: (page: number) => void }) => {
  const { data, isPending, isError, error, refetch } = useUploads(page);

  if (isPending) {
    return (
      <div className="card overflow-hidden">
        <TableSkeleton rows={5} columns={5} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="card">
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (data.data.length === 0) {
    return (
      <div className="card">
        <EmptyState
          title="Todavia no hay cargas"
          description="Sube tu primer CSV para verlo procesarse en tiempo real."
          action={
            <Link
              href="/uploads/new"
              className="rounded-[var(--radius-control)] bg-[var(--primary)] px-3.5 py-2 text-sm font-medium text-[var(--primary-foreground)]"
            >
              Nueva carga
            </Link>
          }
        />
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(data.total / UPLOADS_PAGE_SIZE));

  return (
    <>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="uploads-table">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                <th className="px-4 py-3 font-medium">Archivo</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Subido</th>
                <th className="px-4 py-3 font-medium">Filas procesadas</th>
                <th className="px-4 py-3 font-medium">Fallidas</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {data.data.map((upload) => (
                <tr key={upload.id} className="transition-colors hover:bg-[var(--surface-elevated)]">
                  <td className="max-w-[220px] truncate px-4 py-3.5 font-medium">{upload.fileName}</td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={upload.status} />
                  </td>
                  <td className="tabular px-4 py-3.5 text-[var(--muted-foreground)]">{formatDate(upload.createdAt)}</td>
                  <td className="tabular px-4 py-3.5">{formatRows(upload.processedRows, upload.totalRows)}</td>
                  <td className="tabular px-4 py-3.5">
                    {upload.failedRows !== null && upload.failedRows > 0 ? (
                      <span style={{ color: 'var(--status-failed)' }}>{upload.failedRows}</span>
                    ) : (
                      <span className="text-[var(--muted-foreground)]">{upload.failedRows ?? 0}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/uploads/${upload.id}`}
                      className="inline-flex items-center gap-1 text-[var(--muted-foreground)] transition-colors hover:text-[var(--primary)]"
                    >
                      Ver
                      <ChevronRight className="size-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm">
        <p className="text-[var(--muted-foreground)]">
          {data.total} carga{data.total === 1 ? '' : 's'} en total
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 transition-colors hover:bg-[var(--surface-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="tabular text-[var(--muted-foreground)]">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 transition-colors hover:bg-[var(--surface-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      </div>
    </>
  );
};
