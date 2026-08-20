'use client';

import { useState } from 'react';

import { EmptyState, ErrorState, TableSkeleton } from '@/shared/components/StateViews';
import { RESULTS_PAGE_SIZE, useUploadResults } from '../hooks/useUploadResults';

export const ResultsTable = ({ uploadId }: { uploadId: string }) => {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, error, refetch } = useUploadResults(uploadId, page, true);

  if (isPending) {
    return (
      <div className="card overflow-hidden">
        <TableSkeleton rows={6} columns={4} />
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
        <EmptyState title="Sin datos procesados" description="Este archivo no genero filas validas." />
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(data.total / RESULTS_PAGE_SIZE));

  return (
    <>
      <div className="card overflow-hidden" data-testid="results-table">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <p className="text-sm font-medium">Datos procesados</p>
          <p className="tabular text-xs text-[var(--muted-foreground)]">{data.total} filas</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                <th className="px-4 py-2.5 font-medium">Fila</th>
                <th className="px-4 py-2.5 font-medium">Categoria</th>
                <th className="px-4 py-2.5 font-medium">Cantidad</th>
                <th className="px-4 py-2.5 font-medium">Unidad</th>
                <th className="px-4 py-2.5 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {data.data.map((row) => (
                <tr key={row.id} className="transition-colors hover:bg-[var(--surface-elevated)]">
                  <td className="tabular px-4 py-2.5 text-[var(--muted-foreground)]">{row.rowNumber}</td>
                  <td className="px-4 py-2.5">{row.category}</td>
                  <td className="tabular px-4 py-2.5">{row.amount}</td>
                  <td className="px-4 py-2.5 text-[var(--muted-foreground)]">{row.unit}</td>
                  <td className="tabular px-4 py-2.5 text-[var(--muted-foreground)]">{row.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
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
            onClick={() => setPage(page + 1)}
            className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 transition-colors hover:bg-[var(--surface-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      )}
    </>
  );
};
