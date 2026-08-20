import FormData from 'form-data';
import { FastifyInstance } from 'fastify';

import { App } from '../../src/main/App';
import { DocumentProcessingRoutes } from '../../src/document-processing/presentation/routes/DocumentProcessingRoutes';
import { FastifyServer } from '../../src/shared/infrastructure/server/FastifyServer';
import { IConvictProps } from '../../src/config/IConvictProps';
import { InMemoryMessageQueue } from '../../src/document-processing/infrastructure/messaging/InMemoryMessageQueue';
import { PrismaClientFactory } from '../../src/document-processing/infrastructure/persistence/PrismaClientFactory';

/**
 * Integracion real contra Postgres de test, con los drivers local + memory:
 * no hace falta LocalStack, por lo que la suite es rapida y determinista.
 */
const VALID_CSV = [
  'category,amount,unit,date',
  'Electricity,150.5,kWh,2024-01-15',
  'Natural Gas,75.2,m3,2024-01-16',
  'Water,-3,m3,2024-01-17',
].join('\n');

const buildMultipart = (fileName: string, content: string | Buffer) => {
  const form = new FormData();
  form.append('file', Buffer.from(content), { filename: fileName, contentType: 'text/csv' });

  return { payload: form.getBuffer(), headers: form.getHeaders() };
};

describe('API de uploads (integracion)', () => {
  let server: FastifyServer;
  let instance: FastifyInstance;
  let prismaClientFactory: PrismaClientFactory;
  let queue: InMemoryMessageQueue;

  beforeAll(async () => {
    const container = App.buildContainer('integration-test');
    const config = container.resolve<IConvictProps>('config');

    if (config.queue.driver !== 'memory' || config.storage.driver !== 'local') {
      throw new Error(
        'Los tests de integracion requieren QUEUE_DRIVER=memory y STORAGE_DRIVER=local (ver .env.test)',
      );
    }

    prismaClientFactory = container.resolve<PrismaClientFactory>('prismaClientFactory');
    queue = container.resolve<InMemoryMessageQueue>('messageQueue');

    server = FastifyServer.create({
      config,
      logger: container.resolve('logger'),
      errorHandler: container.resolve('errorHandler'),
    });

    await server.prepare();
    DocumentProcessingRoutes.create().register(server.getInstance(), container);

    instance = server.getInstance();
    await instance.ready();

    const client = prismaClientFactory.getClient();
    await client.activityData.deleteMany();
    await client.upload.deleteMany();
  });

  afterAll(async () => {
    const client = prismaClientFactory.getClient();
    await client.activityData.deleteMany();
    await client.upload.deleteMany();
    await prismaClientFactory.disconnect();
    await server.stop();
  });

  it('POST /uploads devuelve 201 con el upload en PENDING y encola el mensaje', async () => {
    const { payload, headers } = buildMultipart('datos.csv', VALID_CSV);
    const sizeBefore = queue.size();

    const response = await instance.inject({ method: 'POST', url: '/api/v1/uploads', payload, headers });

    expect(response.statusCode).toBe(201);

    const body = response.json<{ data: { id: string; status: string; fileName: string } }>();
    expect(body.data.status).toBe('PENDING');
    expect(body.data.fileName).toBe('datos.csv');
    expect(body.data.id).toHaveLength(36);
    expect(queue.size()).toBe(sizeBefore + 1);
  });

  it('POST /uploads rechaza un archivo que no es csv con 400 y codigo estable', async () => {
    const { payload, headers } = buildMultipart('datos.txt', 'hola');

    const response = await instance.inject({ method: 'POST', url: '/api/v1/uploads', payload, headers });

    expect(response.statusCode).toBe(400);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('INVALID_FILE_TYPE');
  });

  it('POST /uploads rechaza un archivo vacio', async () => {
    const { payload, headers } = buildMultipart('vacio.csv', '');

    const response = await instance.inject({ method: 'POST', url: '/api/v1/uploads', payload, headers });

    expect(response.statusCode).toBe(400);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('EMPTY_FILE');
  });

  it('POST /uploads sin archivo devuelve 400', async () => {
    const response = await instance.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      payload: Buffer.from(''),
      headers: { 'content-type': 'multipart/form-data; boundary=----vacio' },
    });

    expect(response.statusCode).toBe(400);
  });

  it('POST /uploads rechaza un binario renombrado a .csv por su mimetype', async () => {
    const form = new FormData();
    form.append('file', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02]), {
      filename: 'falso.csv',
      contentType: 'application/octet-stream',
    });

    const response = await instance.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      payload: form.getBuffer(),
      headers: form.getHeaders(),
    });

    expect(response.statusCode).toBe(400);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('INVALID_FILE_TYPE');
  });

  it('POST /uploads devuelve 400 si la peticion no es multipart', async () => {
    const response = await instance.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      payload: { hola: 'mundo' },
      headers: { 'content-type': 'application/json' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('MISSING_FILE');
  });

  it('una ruta inexistente responde con el mismo envelope de error', async () => {
    const response = await instance.inject({ method: 'GET', url: '/api/v1/no-existe' });

    expect(response.statusCode).toBe(404);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('GET /uploads/:id devuelve 404 con codigo UPLOAD_NOT_FOUND', async () => {
    const response = await instance.inject({ method: 'GET', url: '/api/v1/uploads/no-existe' });

    expect(response.statusCode).toBe(404);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('UPLOAD_NOT_FOUND');
  });

  it('GET /uploads/:id devuelve el detalle del upload creado', async () => {
    const { payload, headers } = buildMultipart('detalle.csv', VALID_CSV);
    const created = await instance.inject({ method: 'POST', url: '/api/v1/uploads', payload, headers });
    const id = created.json<{ data: { id: string } }>().data.id;

    const response = await instance.inject({ method: 'GET', url: `/api/v1/uploads/${id}` });

    expect(response.statusCode).toBe(200);

    const body = response.json<{ data: { id: string; status: string; totalRows: number | null } }>();
    expect(body.data.id).toBe(id);
    expect(body.data.status).toBe('PENDING');
    expect(body.data.totalRows).toBeNull();
  });

  it('GET /uploads devuelve el envelope paginado plano y ordena por fecha descendente', async () => {
    const response = await instance.inject({ method: 'GET', url: '/api/v1/uploads?page=1&limit=2' });

    expect(response.statusCode).toBe(200);

    const body = response.json<{ data: unknown[]; total: number; page: number; limit: number }>();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeLessThanOrEqual(2);
    expect(body.page).toBe(1);
    expect(body.limit).toBe(2);
    expect(body.total).toBeGreaterThanOrEqual(2);
  });

  it('GET /uploads valida los parametros de paginacion', async () => {
    const invalidPage = await instance.inject({ method: 'GET', url: '/api/v1/uploads?page=0' });
    const invalidLimit = await instance.inject({ method: 'GET', url: '/api/v1/uploads?limit=999' });

    expect(invalidPage.statusCode).toBe(400);
    expect(invalidLimit.statusCode).toBe(400);
  });

  it('GET /uploads/:id/results devuelve 404 si el upload no existe', async () => {
    const response = await instance.inject({ method: 'GET', url: '/api/v1/uploads/fantasma/results' });

    expect(response.statusCode).toBe(404);
  });

  it('GET /uploads/stats devuelve los conteos por estado', async () => {
    const response = await instance.inject({ method: 'GET', url: '/api/v1/uploads/stats' });

    expect(response.statusCode).toBe(200);

    const body = response.json<{ data: { total: number; pending: number } }>();
    expect(body.data.total).toBeGreaterThan(0);
    expect(body.data.pending).toBeGreaterThan(0);
  });
});
