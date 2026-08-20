'use client';

import { FileUp, X } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';

import { cn } from '@/shared/lib/cn';

const MAX_BYTES = 5 * 1024 * 1024;

export const UploadDropzone = ({
  file,
  onSelect,
  onError,
  disabled,
}: {
  file: File | null;
  onSelect: (file: File | null) => void;
  onError: (message: string) => void;
  disabled: boolean;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  /** Misma validacion que el backend, adelantada para no gastar un round trip. */
  const validateAndSelect = (candidate: File): void => {
    if (!candidate.name.toLowerCase().endsWith('.csv')) {
      onError('Solo se aceptan archivos con extension .csv');
      return;
    }

    if (candidate.size === 0) {
      onError('El archivo esta vacio');
      return;
    }

    if (candidate.size > MAX_BYTES) {
      onError('El archivo supera el tamano maximo de 5 MB');
      return;
    }

    onSelect(candidate);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);

    const dropped = event.dataTransfer.files[0];
    if (dropped !== undefined) {
      validateAndSelect(dropped);
    }
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        'card flex flex-col items-center justify-center gap-3 border-dashed px-6 py-12 transition-colors',
        isDragging && 'border-[var(--primary)] bg-[var(--surface-elevated)]',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        data-testid="file-input"
        onChange={(event) => {
          const selected = event.target.files?.[0];
          if (selected !== undefined) {
            validateAndSelect(selected);
          }
          event.target.value = '';
        }}
      />

      {file === null ? (
        <>
          <FileUp className="size-8 text-[var(--muted-foreground)]" />
          <div className="text-center">
            <p className="text-sm font-medium">Arrastra tu CSV aqui</p>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">Formato: category, amount, unit, date. Maximo 5 MB.</p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 text-sm transition-colors hover:bg-[var(--surface-elevated)]"
          >
            Seleccionar archivo
          </button>
        </>
      ) : (
        <div className="flex w-full max-w-md items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--surface-elevated)] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium" data-testid="selected-file-name">
              {file.name}
            </p>
            <p className="text-xs text-[var(--muted-foreground)] tabular">{(file.size / 1024).toFixed(1)} KB</p>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label="Quitar archivo"
            className="rounded p-1 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
};
