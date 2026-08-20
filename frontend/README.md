# Frontend — Sistema de Procesamiento Asincrono de Documentos

Interfaz para subir archivos CSV, seguir su procesamiento en tiempo real y consultar los
resultados. Next.js 15 con App Router y un unico tema oscuro.

Ver el [README principal](../README.md) para el contexto completo y
[COMO-PROBARLO.md](../COMO-PROBARLO.md) para la guia de evaluacion.

---

## Stack

| Pieza | Tecnologia | Por que |
|---|---|---|
| Framework | Next.js 15 (App Router) | Rutas por carpeta y componentes de servidor por defecto |
| UI | React 19 + TypeScript 5 | — |
| Estado del servidor | TanStack Query 5 | Cache, invalidacion y **polling que se detiene solo** |
| HTTP | Axios 1.11 | Interceptor que normaliza los errores del backend |
| Estilos | Tailwind CSS 4 | Tokens CSS en `@theme`, sin archivo de configuracion |
| Iconos | lucide-react | — |
| Notificaciones | sonner | Toasts de exito y error |
| E2E | Playwright 1.59 | Flujo critico en navegador real |

---

## Comandos

```bash
npm install
cp .env.local.example .env.local

npm run dev            # http://localhost:3100
npm run build          # build de produccion
npm start              # servir el build

npm run lint
npm run test:e2e       # 4 specs (requiere API, worker y frontend levantados)
npm run test:e2e:ui    # modo interactivo
npm run test:e2e:headed  # con navegador visible
```

> El puerto es el **3100**, no el 3000, para no chocar con otros proyectos Next en la misma
> maquina. Se cambia en el script `dev` de `package.json`.

Variable unica: `NEXT_PUBLIC_API_URL` (por defecto `http://localhost:8000/api/v1`).

---

## Estructura

```
src/
├── app/                          # rutas del App Router
│   ├── layout.tsx                # providers, sidebar y tema
│   ├── globals.css               # tokens del tema oscuro
│   ├── page.tsx                  # dashboard
│   └── uploads/
│       ├── page.tsx              # listado paginado
│       ├── new/page.tsx          # subida
│       └── [id]/page.tsx         # detalle con polling
├── features/document-processing/
│   ├── api/                      # cliente de la API y claves de cache
│   ├── hooks/                    # un hook por caso de uso
│   ├── components/               # componentes del dominio
│   └── types/                    # espejo del contrato del backend
└── shared/
    ├── components/               # sidebar, page header, estados vacio/error/skeleton
    └── lib/                      # axios, query client, cn
```

Las cuatro paginas: dashboard con conteos por estado, listado paginado, formulario de subida
y detalle con progreso y resultados.

---

## Cosas a destacar

### El polling se detiene solo
El detalle consulta cada 3 segundos mientras el upload no llego a un estado terminal, y corta
al llegar. Sin `useEffect`, sin `setInterval`, sin `clearInterval`:

```ts
refetchInterval: (query) => (isTerminalStatus(query.state.data?.status) ? false : 3000)
```

Se puede comprobar en DevTools → Network: peticiones cada 3 s mientras procesa, **ninguna**
despues de COMPLETED.

### Un solo tema oscuro
No hay light mode, ni toggle, ni variantes `dark:`. Los colores son tokens CSS definidos una
vez en `globals.css` y expuestos a Tailwind con `@theme inline`; ningun componente lleva un
hex hardcodeado. Menos superficie de UI y cero bugs de contraste.

Paleta: fondo `#0b0d0f`, superficie `#131619`, borde `#242a30`, acento `#3dd68c`, y un color
por estado (pendiente ambar, procesando azul, completado verde, fallido rojo). La profundidad
se logra con color de superficie y bordes de 1px, sin sombras.

### Errores con codigo, no con string
El interceptor de axios convierte `{ error: { code, message } }` del backend en una clase
`ApiError` con `code` y `status`. La UI puede discriminar por codigo estable en vez de
comparar textos, y distingue un fallo de red de un error de negocio.

### Validacion adelantada, no duplicada
El dropzone valida extension, tamano y archivo vacio antes de enviar, para no gastar un
round trip. El backend vuelve a validar todo: la del cliente es comodidad, no seguridad.

### Estados explicitos en cada vista
Loading con skeletons (nunca un spinner de pantalla completa), vacio con llamada a la accion,
y error con boton de reintento. La subida muestra progreso real con `onUploadProgress`.

### Tipos como espejo del contrato
`types/upload.types.ts` refleja exactamente lo que devuelve la API (spec seccion 4). Si el
backend cambia el contrato, el compilador lo detecta en el punto de uso.

---

## Tests e2e

```
e2e/
├── global-setup.ts        # preflight: API, worker y frontend levantados
└── upload-flow.spec.ts    # 4 specs
```

Cubren el flujo critico completo (subir el CSV, esperar el polling, ver los resultados y las
filas rechazadas), el rechazo de archivos no CSV en el cliente, el listado con navegacion al
detalle y el dashboard.

El `global-setup` comprueba que las tres piezas del sistema esten corriendo y falla en un
segundo indicando cual falta, en vez de esperar un timeout de 60 s con un error que no
explica nada.

```bash
npx playwright test --headed   # verlo ejecutarse en un navegador real
```
