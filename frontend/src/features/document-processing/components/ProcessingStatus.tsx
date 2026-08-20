import { Loader2 } from 'lucide-react';

import type { Upload } from '../types/upload.types';

/** Barra de avance real: el worker persiste el progreso por lote. */
export const ProcessingStatus = ({ upload }: { upload: Upload }) => {
  const total = upload.totalRows ?? 0;
  const done = (upload.processedRows ?? 0) + (upload.failedRows ?? 0);
  const percentage = total > 0 ? Math.min(100, Math.round((done * 100) / total)) : null;

  return (
    <div className="card p-5" data-testid="processing-status">
      <div className="flex items-center gap-2.5">
        <Loader2 className="size-4 animate-spin text-[var(--status-processing)]" />
        <p className="text-sm font-medium">
          {upload.status === 'PENDING' ? 'En cola, esperando al worker…' : 'Procesando el archivo…'}
        </p>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-[var(--muted-foreground)]">
          <span className="tabular">
            {total > 0 ? `${done} de ${total} filas` : 'Leyendo el archivo…'}
          </span>
          {percentage !== null && <span className="tabular">{percentage}%</span>}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-elevated)]">
          <div
            className="h-full rounded-full bg-[var(--status-processing)] transition-[width] duration-500"
            style={{
              width: percentage === null ? '25%' : `${percentage}%`,
              opacity: percentage === null ? 0.5 : 1,
            }}
          />
        </div>
      </div>

      <p className="mt-3 text-xs text-[var(--muted-foreground)]">
        La pagina se actualiza sola cada 3 segundos y deja de consultar cuando el proceso termina.
      </p>
    </div>
  );
};
