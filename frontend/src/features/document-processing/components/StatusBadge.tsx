import type { UploadStatus } from '../types/upload.types';

const STATUS_CONFIG: Record<UploadStatus, { label: string; color: string }> = {
  PENDING: { label: 'Pendiente', color: 'var(--status-pending)' },
  PROCESSING: { label: 'Procesando', color: 'var(--status-processing)' },
  COMPLETED: { label: 'Completado', color: 'var(--status-completed)' },
  FAILED: { label: 'Fallido', color: 'var(--status-failed)' },
};

/** Fondo del color al 12% + punto solido: legible sobre fondo oscuro. */
export const StatusBadge = ({ status }: { status: UploadStatus }) => {
  const config = STATUS_CONFIG[status];

  return (
    <span
      data-testid={`status-badge-${status}`}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{
        color: config.color,
        backgroundColor: `color-mix(in srgb, ${config.color} 12%, transparent)`,
      }}
    >
      <span
        className="size-1.5 rounded-full"
        style={{
          backgroundColor: config.color,
          animation: status === 'PROCESSING' ? 'pulse 1.5s ease-in-out infinite' : undefined,
        }}
      />
      {config.label}
    </span>
  );
};
