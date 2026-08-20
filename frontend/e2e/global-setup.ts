import { execSync } from 'child_process';

/**
 * Preflight de la suite e2e: comprueba que las tres piezas del sistema estan
 * levantadas antes de correr nada. Sin esto, un worker caido hace fallar el
 * flujo principal a los 60 s con un "elemento no encontrado" que no dice nada.
 */
const API_URL = process.env.E2E_API_URL ?? 'http://localhost:8000';
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3100';

const check = async (url: string, name: string, hint: string): Promise<void> => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });

    if (!response.ok) {
      throw new Error(`respondio ${response.status}`);
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`\n\n  [e2e] ${name} no responde en ${url} (${reason}).\n  ${hint}\n`);
  }
};

const checkWorker = (): void => {
  try {
    execSync('pgrep -f FileProcessingWorker', { stdio: 'pipe' });
  } catch {
    throw new Error(
      '\n\n  [e2e] El worker de procesamiento no esta corriendo.\n' +
        '  Sin el, los uploads se quedan en PENDING y el flujo principal falla.\n' +
        '  Levantalo con: cd backend && npm run worker\n',
    );
  }
};

const globalSetup = async (): Promise<void> => {
  await check(`${API_URL}/health`, 'La API', 'Levantala con: cd backend && npm run dev');
  await check(BASE_URL, 'El frontend', 'Levantalo con: cd frontend && npm run dev');
  checkWorker();
};

export default globalSetup;
