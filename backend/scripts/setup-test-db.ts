/**
 * Prepara la base de datos de tests: copia .env.test si falta, crea la base si
 * no existe y aplica las migraciones. Se ejecuta antes de `npm test` para que
 * un clon limpio no requiera pasos manuales.
 */
import { config as loadDotEnv } from 'dotenv';
import { Client } from 'pg';
import { copyFileSync, existsSync } from 'fs';
import { execSync } from 'child_process';
import { resolve } from 'path';

const ENV_TEST = resolve(__dirname, '..', '.env.test');
const ENV_TEST_EXAMPLE = resolve(__dirname, '..', '.env.test.example');
const SCHEMA = './src/document-processing/infrastructure/persistence/models/schema.prisma';

const ensureEnvFile = (): void => {
  if (!existsSync(ENV_TEST)) {
    copyFileSync(ENV_TEST_EXAMPLE, ENV_TEST);
    console.error('[test-setup] .env.test creado a partir de .env.test.example');
  }
};

const ensureDatabase = async (databaseUrl: string): Promise<void> => {
  const url = new URL(databaseUrl);
  const databaseName = url.pathname.replace('/', '');

  url.pathname = '/postgres';
  const client = new Client({ connectionString: url.toString() });

  await client.connect();

  const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [databaseName]);

  if (existing.rowCount === 0) {
    await client.query(`CREATE DATABASE "${databaseName}"`);
    console.error(`[test-setup] base de datos "${databaseName}" creada`);
  }

  await client.end();
};

const main = async (): Promise<void> => {
  ensureEnvFile();
  loadDotEnv({ path: ENV_TEST });

  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl === undefined) {
    throw new Error('DATABASE_URL no esta definida en .env.test');
  }

  await ensureDatabase(databaseUrl);

  // db push en vez de migrate deploy: la base de tests es desechable y no
  // necesita historial de migraciones, y asi el comando es idempotente.
  execSync(`npx prisma db push --schema=${SCHEMA} --skip-generate --accept-data-loss`, {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
};

void main().catch((error: unknown) => {
  console.error('[test-setup] fallo la preparacion de la base de tests:', error);
  process.exit(1);
});
