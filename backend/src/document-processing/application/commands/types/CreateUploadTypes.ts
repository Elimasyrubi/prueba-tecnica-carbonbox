export type CreateUploadInput = {
  readonly fileName: string;
  readonly content: Buffer;
  readonly userId: string;
};

export type CreateUploadResult = {
  readonly id: string;
  readonly fileName: string;
  readonly status: string;
  readonly createdAt: string;
};
