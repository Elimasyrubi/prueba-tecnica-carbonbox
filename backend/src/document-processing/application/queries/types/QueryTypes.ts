export type UploadSummary = {
  readonly id: string;
  readonly fileName: string;
  readonly status: string;
  readonly userId: string;
  readonly totalRows: number | null;
  readonly processedRows: number | null;
  readonly failedRows: number | null;
  readonly errorMessage: string | null;
  readonly validationErrors: readonly { rowNumber: number; field: string; reason: string }[] | null;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type PaginatedResult<T> = {
  readonly data: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
};

export type ActivityDataSummary = {
  readonly id: string;
  readonly rowNumber: number;
  readonly category: string;
  readonly amount: number;
  readonly unit: string;
  readonly date: string;
};

export type UploadStatsResult = {
  readonly total: number;
  readonly pending: number;
  readonly processing: number;
  readonly completed: number;
  readonly failed: number;
};
