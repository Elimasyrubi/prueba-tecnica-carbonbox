'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { use, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { ErrorState, TableSkeleton } from '@/shared/components/StateViews';
import { isTerminalStatus } from '@/features/document-processing/types/upload.types';
import { PageHeader } from '@/shared/components/PageHeader';
import { ProcessingStatus } from '@/features/document-processing/components/ProcessingStatus';
import { queryKeys } from '@/features/document-processing/api/queryKeys';
import { ResultsTable } from '@/features/document-processing/components/ResultsTable';
import { StatusBadge } from '@/features/document-processing/components/StatusBadge';
import { useUpload } from '@/features/document-processing/hooks/useUpload';
import { ValidationErrorsTable } from '@/features/document-processing/components/ValidationErrorsTable';

const Metric = ({ label, value, color }: { label: string; value: string | number; color?: string }) => (
  <div className="card p-4">
    <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
    <p className="tabular mt-1.5 text-2xl font-semibold" style={color === undefined ? undefined : { color }}>
      {value}
    </p>
  </div>
);

const UploadDetailPage = ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const { data: upload, isPending, isError, error, refetch } = useUpload(id);
  const wasTerminal = useRef(false);

  // Al llegar a estado terminal se refrescan resultados y stats una sola vez.
  useEffect(() => {
    if (upload === undefined) {
      return;
    }

    const terminal = isTerminalStatus(upload.status);

    if (terminal && !wasTerminal.current) {
      wasTerminal.current = true;
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.all, predicate: (query) => query.queryKey.includes('results') });
    }
  }, [upload, queryClient]);

  if (isPending) {
    return (
      <>
        <PageHeader title="Cargando…" />
        <div className="card overflow-hidden">
          <TableSkeleton rows={4} columns={3} />
        </div>
      </>
    );
  }

  if (isError) {
    return (
      <>
        <PageHeader title="Detalle de la carga" />
        <div className="card">
          <ErrorState message={error.message} onRetry={() => void refetch()} />
        </div>
      </>
    );
  }

  const isFinished = isTerminalStatus(upload.status);

  return (
    <>
      <PageHeader
        title={upload.fileName}
        description={`Subido el ${new Date(upload.createdAt).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' })}`}
        action={
          <Link
            href="/uploads"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 text-sm transition-colors hover:bg-[var(--surface-elevated)]"
          >
            <ArrowLeft className="size-3.5" />
            Volver
          </Link>
        }
      />

      <div className="mb-6 flex items-center gap-3" data-testid="upload-status">
        <StatusBadge status={upload.status} />
        <span className="font-mono text-xs text-[var(--muted-foreground)]">{upload.id}</span>
      </div>

      {!isFinished && (
        <div className="mb-6">
          <ProcessingStatus upload={upload} />
        </div>
      )}

      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric label="Filas totales" value={upload.totalRows ?? '—'} />
        <Metric label="Procesadas" value={upload.processedRows ?? '—'} color="var(--status-completed)" />
        <Metric
          label="Fallidas"
          value={upload.failedRows ?? '—'}
          color={upload.failedRows !== null && upload.failedRows > 0 ? 'var(--status-failed)' : undefined}
        />
        <Metric label="Estado" value={upload.status} />
      </section>

      {upload.status === 'FAILED' && upload.errorMessage !== null && (
        <div
          className="mb-6 flex items-start gap-3 rounded-[var(--radius-card)] border p-4"
          data-testid="failure-message"
          style={{
            borderColor: 'color-mix(in srgb, var(--status-failed) 35%, transparent)',
            backgroundColor: 'color-mix(in srgb, var(--status-failed) 8%, transparent)',
          }}
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--status-failed)' }} />
          <div>
            <p className="text-sm font-medium" style={{ color: 'var(--status-failed)' }}>
              El procesamiento fallo
            </p>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">{upload.errorMessage}</p>
          </div>
        </div>
      )}

      {upload.validationErrors !== null && upload.validationErrors.length > 0 && (
        <div className="mb-6">
          <ValidationErrorsTable errors={upload.validationErrors} />
        </div>
      )}

      {upload.status === 'COMPLETED' && <ResultsTable uploadId={upload.id} />}
    </>
  );
};

export default UploadDetailPage;
