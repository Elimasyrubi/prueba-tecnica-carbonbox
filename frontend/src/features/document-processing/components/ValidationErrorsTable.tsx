import type { ValidationErrorDetail } from '../types/upload.types';

export const ValidationErrorsTable = ({ errors }: { errors: ValidationErrorDetail[] }) => (
  <div className="card overflow-hidden" data-testid="validation-errors">
    <div className="border-b border-[var(--border)] px-4 py-3">
      <p className="text-sm font-medium">Filas rechazadas</p>
      <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
        Se muestran hasta 50 errores; el resto queda contabilizado en el total de fallidas.
      </p>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
            <th className="px-4 py-2.5 font-medium">Fila</th>
            <th className="px-4 py-2.5 font-medium">Campo</th>
            <th className="px-4 py-2.5 font-medium">Motivo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {errors.map((error) => (
            <tr key={`${error.rowNumber}-${error.field}`}>
              <td className="tabular px-4 py-2.5">{error.rowNumber}</td>
              <td className="px-4 py-2.5 font-mono text-xs" style={{ color: 'var(--status-failed)' }}>
                {error.field}
              </td>
              <td className="px-4 py-2.5 text-[var(--muted-foreground)]">{error.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
