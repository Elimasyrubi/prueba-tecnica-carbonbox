# Flujo del sistema

## Secuencia completa

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant FE as Frontend (Next.js)
    participant API as API (Fastify)
    participant S3 as S3 / filesystem
    participant DB as PostgreSQL
    participant Q as SQS
    participant W as Worker

    U->>FE: arrastra sample-data.csv
    FE->>FE: valida extension y tamano en el cliente
    FE->>API: POST /api/v1/uploads (multipart)

    API->>API: FileName.create() + mimetype + tamano
    API->>S3: put uploads/{uploadId}/{fileName}
    API->>DB: insert Upload (PENDING)
    API->>Q: send { uploadId, fileKey }
    Note over API,Q: el mensaje se publica DESPUES de persistir:<br/>al reves el worker podria no encontrar la fila
    API-->>FE: 201 { id, status: PENDING }

    FE->>FE: redirige a /uploads/{id}

    loop cada 3 s mientras no sea terminal
        FE->>API: GET /api/v1/uploads/{id}
        API->>DB: select
        API-->>FE: { status, totalRows, processedRows, failedRows }
    end

    Q-->>W: receive (long polling 20 s)
    W->>S3: get object (pasada previa)
    W->>W: countRows() para conocer el total
    W->>DB: update Upload (PROCESSING, totalRows)

    W->>S3: get object (stream de procesamiento)

    loop por cada lote de 500 filas
        W->>W: valida fila con los value objects del dominio
        W->>DB: createMany(skipDuplicates)
        W->>DB: update progreso parcial
    end

    alt al menos una fila valida
        W->>DB: update Upload (COMPLETED + contadores)
    else ninguna fila valida o error irrecuperable
        W->>DB: update Upload (FAILED + errorMessage)
    end

    W->>Q: deleteMessage
    Note over W,Q: si el handler lanza, el mensaje NO se borra:<br/>SQS lo reentrega y tras 3 intentos va a la DLQ

    FE->>API: GET /api/v1/uploads/{id}
    API-->>FE: { status: COMPLETED }
    FE->>FE: detiene el polling
    FE->>API: GET /api/v1/uploads/{id}/results
    API-->>FE: { data: [...], total: 50 }
    FE-->>U: tabla de resultados y filas rechazadas
```

## Maquina de estados del agregado Upload

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /uploads
    PENDING --> PROCESSING: el worker toma el mensaje
    PENDING --> FAILED: el archivo no se puede leer
    PROCESSING --> COMPLETED: al menos una fila valida
    PROCESSING --> FAILED: cero filas validas o error del stream
    COMPLETED --> [*]
    FAILED --> [*]

    note right of COMPLETED
        Estados terminales inmutables.
        Reprocesar un mensaje sobre un
        upload terminal no hace nada:
        es la primera defensa de
        idempotencia.
    end note
```

## Que hace idempotente al worker

SQS entrega **al menos una vez**: el mismo mensaje puede llegar dos veces. Tres defensas:

1. **Guard de estado terminal**: si el upload ya esta COMPLETED o FAILED, el handler
   devuelve sin escribir nada y el mensaje se ackea.
2. **`@@unique([uploadId, rowNumber])` + `createMany({ skipDuplicates: true })`**: aunque
   el mismo lote se inserte dos veces, las filas ya escritas se ignoran.
3. **`countByUploadId()` al cerrar**: el conteo final se lee de la base, no del contador
   en memoria, para que un reproceso parcial no reporte de menos.

Verificado en la practica: republicar el mensaje de un upload completado deja la base
exactamente igual, con 50 filas y no 100.
