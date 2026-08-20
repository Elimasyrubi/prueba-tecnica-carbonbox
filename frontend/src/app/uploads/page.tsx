'use client';

import Link from 'next/link';
import { useState } from 'react';

import { PageHeader } from '@/shared/components/PageHeader';
import { UploadList } from '@/features/document-processing/components/UploadList';

const UploadsPage = () => {
  const [page, setPage] = useState(1);

  return (
    <>
      <PageHeader
        title="Cargas"
        description="Historial de archivos subidos y su estado de procesamiento."
        action={
          <Link
            href="/uploads/new"
            className="rounded-[var(--radius-control)] bg-[var(--primary)] px-3.5 py-2 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
          >
            Nueva carga
          </Link>
        }
      />

      <UploadList page={page} onPageChange={setPage} />
    </>
  );
};

export default UploadsPage;
