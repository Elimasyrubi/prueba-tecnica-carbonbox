'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { PageHeader } from '@/shared/components/PageHeader';
import { UploadDropzone } from '@/features/document-processing/components/UploadDropzone';
import { useCreateUpload } from '@/features/document-processing/hooks/useCreateUpload';

const NewUploadPage = () => {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const { mutate, isPending, progress } = useCreateUpload();

  const handleSubmit = (): void => {
    if (file === null) {
      return;
    }

    mutate(file, {
      onSuccess: (created) => {
        toast.success('Archivo subido', { description: 'El procesamiento comenzara en unos segundos.' });
        router.push(`/uploads/${created.id}`);
      },
      onError: (error) => {
        toast.error('No se pudo subir el archivo', { description: error.message });
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Nueva carga"
        description="Sube un CSV con datos de actividad. El procesamiento ocurre en segundo plano."
        action={
          <Link
            href="/uploads"
            className="rounded-[var(--radius-control)] border border-[var(--border)] px-3 py-1.5 text-sm transition-colors hover:bg-[var(--surface-elevated)]"
          >
            Volver
          </Link>
        }
      />

      <div className="max-w-2xl">
        <UploadDropzone
          file={file}
          disabled={isPending}
          onSelect={setFile}
          onError={(message) => toast.error('Archivo no valido', { description: message })}
        />

        {isPending && (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-xs text-[var(--muted-foreground)]">
              <span>Subiendo…</span>
              <span className="tabular">{progress}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={file === null || isPending}
          onClick={handleSubmit}
          data-testid="submit-upload"
          className="mt-5 w-full rounded-[var(--radius-control)] bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isPending ? 'Subiendo…' : 'Subir y procesar'}
        </button>

        <div className="card mt-6 p-5">
          <p className="text-sm font-medium">Formato esperado</p>
          <pre className="mt-3 overflow-x-auto rounded-[var(--radius-control)] bg-[var(--surface-elevated)] p-3 font-mono text-xs text-[var(--muted-foreground)]">
{`category,amount,unit,date
Electricity,150.5,kWh,2024-01-15
Natural Gas,75.2,m3,2024-01-16`}
          </pre>
          <ul className="mt-3 space-y-1 text-sm text-[var(--muted-foreground)]">
            <li>Las cuatro columnas son obligatorias.</li>
            <li>amount debe ser un numero mayor a cero.</li>
            <li>date debe cumplir el formato YYYY-MM-DD.</li>
            <li>Las filas invalidas no detienen el proceso: se reportan aparte.</li>
          </ul>
        </div>
      </div>
    </>
  );
};

export default NewUploadPage;
