export type ProcessFileInput = {
  readonly uploadId: string;
  readonly fileKey: string;
};

export type ProcessFileResult = {
  readonly uploadId: string;
  readonly status: string;
  readonly totalRows: number;
  readonly processedRows: number;
  readonly failedRows: number;
  readonly skipped: boolean;
};
