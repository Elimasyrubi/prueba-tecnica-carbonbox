/**
 * Piezas reutilizables de JSON Schema para las rutas.
 * Al declararlas en la ruta, Fastify valida y Swagger documenta con la misma
 * fuente de verdad: no hay forma de que la doc se desincronice del contrato.
 */

export const successEnvelopeSchema = (dataSchema: object): object => ({
  type: 'object',
  required: ['data'],
  properties: { data: dataSchema },
});

export const paginatedEnvelopeSchema = (itemSchema: object): object => ({
  type: 'object',
  required: ['data', 'total', 'page', 'limit'],
  properties: {
    data: { type: 'array', items: itemSchema },
    total: { type: 'integer' },
    page: { type: 'integer' },
    limit: { type: 'integer' },
  },
});

export const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message'],
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        context: { type: 'object', additionalProperties: true },
      },
    },
  },
};

export const validationErrorDetailSchema = {
  type: 'object',
  required: ['rowNumber', 'field', 'reason'],
  properties: {
    rowNumber: { type: 'integer' },
    field: { type: 'string' },
    reason: { type: 'string' },
  },
};

export const uploadSummarySchema = {
  type: 'object',
  required: ['id', 'fileName', 'status', 'userId', 'createdAt', 'updatedAt'],
  properties: {
    id: { type: 'string' },
    fileName: { type: 'string' },
    status: { type: 'string', enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'] },
    userId: { type: 'string' },
    totalRows: { type: ['integer', 'null'] },
    processedRows: { type: ['integer', 'null'] },
    failedRows: { type: ['integer', 'null'] },
    errorMessage: { type: ['string', 'null'] },
    validationErrors: {
      type: ['array', 'null'],
      items: validationErrorDetailSchema,
    },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

export const createUploadResultSchema = {
  type: 'object',
  required: ['id', 'fileName', 'status', 'createdAt'],
  properties: {
    id: { type: 'string' },
    fileName: { type: 'string' },
    status: { type: 'string' },
    createdAt: { type: 'string', format: 'date-time' },
  },
};

export const activityDataSchema = {
  type: 'object',
  required: ['id', 'rowNumber', 'category', 'amount', 'unit', 'date'],
  properties: {
    id: { type: 'string' },
    rowNumber: { type: 'integer' },
    category: { type: 'string' },
    amount: { type: 'number' },
    unit: { type: 'string' },
    date: { type: 'string', format: 'date' },
  },
};

export const uploadStatsSchema = {
  type: 'object',
  required: ['total', 'pending', 'processing', 'completed', 'failed'],
  properties: {
    total: { type: 'integer' },
    pending: { type: 'integer' },
    processing: { type: 'integer' },
    completed: { type: 'integer' },
    failed: { type: 'integer' },
  },
};

export const paginationQuerySchema = {
  type: 'object',
  properties: {
    page: { type: 'integer', minimum: 1, default: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
  },
};

export const uploadIdParamSchema = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', description: 'Identificador del upload' },
  },
};
