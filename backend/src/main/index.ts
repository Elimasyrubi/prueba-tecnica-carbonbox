import { App } from './App';

const bootstrap = async (): Promise<void> => {
  const app = App.create();

  await app.start();

  const shutdown = async (signal: string): Promise<void> => {
    console.error(`\nRecibido ${signal}, cerrando la API...`);
    await app.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
};

void bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});
