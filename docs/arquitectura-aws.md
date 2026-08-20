# Arquitectura AWS de referencia

Diagrama del despliegue productivo del sistema. En local, LocalStack emula S3 y SQS
con el mismo protocolo, por lo que el codigo de aplicacion es identico en ambos casos:
solo cambian el endpoint y las credenciales, que vienen por variables de entorno.

## Vista general

```mermaid
flowchart TB
    user([Usuario])

    subgraph edge["Internet"]
        cf["CloudFront / Amplify<br/>frontend Next.js"]
    end

    subgraph vpc["VPC 10.0.0.0/16"]
        subgraph public["Subnets publicas (2 AZ)"]
            alb["Application Load Balancer<br/>HTTPS 443"]
            nat["NAT Gateway"]
        end

        subgraph privateApp["Subnets privadas de aplicacion (2 AZ)"]
            api["ECS Fargate: api-service<br/>2+ tasks, autoscaling por CPU<br/>puerto 8000"]
            worker["ECS Fargate: worker-service<br/>1+ tasks, autoscaling por<br/>ApproximateNumberOfMessagesVisible"]
        end

        subgraph privateData["Subnets privadas de datos (2 AZ)"]
            rds[("RDS PostgreSQL 15<br/>Multi-AZ, cifrado en reposo")]
        end
    end

    subgraph managed["Servicios gestionados"]
        s3[("S3<br/>bucket privado de uploads<br/>lifecycle: IA 30d, borrado 365d")]
        sqs["SQS: file-processing<br/>visibility 60s"]
        dlq["SQS: file-processing-dlq<br/>maxReceiveCount 3"]
        secrets["Secrets Manager<br/>credenciales de RDS"]
        cw["CloudWatch<br/>logs, metricas y alarmas"]
    end

    user --> cf
    cf -->|"REST /api/v1"| alb
    alb --> api

    api -->|"1. put object"| s3
    api -->|"2. insert Upload PENDING"| rds
    api -->|"3. send message"| sqs

    sqs -->|"long polling"| worker
    worker -->|"get object"| s3
    worker -->|"insert ActivityData<br/>update Upload"| rds
    sqs -.->|"tras 3 recepciones"| dlq

    api --> secrets
    worker --> secrets
    api --> cw
    worker --> cw
    dlq -.->|"alarma > 0"| cw
    worker --> nat
    api --> nat
```

## Decisiones de la topologia

| Componente | Decision | Por que |
|---|---|---|
| ALB en subnets publicas | Unico punto de entrada HTTPS | Las tasks nunca se exponen a internet |
| API y worker como **servicios ECS separados** | Escalan con metricas distintas | La API escala por CPU y latencia; el worker por profundidad de cola. Juntos, un pico de archivos degradaria la API |
| Worker con autoscaling por `ApproximateNumberOfMessagesVisible` | Target tracking | Es la metrica que refleja el trabajo pendiente real, no el uso de CPU |
| RDS Multi-AZ en subnets privadas | Failover automatico | Sin acceso desde internet; solo los security groups de API y worker |
| S3 privado con lifecycle | IA a los 30 dias, borrado al ano | Los CSV solo se leen una vez, al procesarse |
| SQS con DLQ y `maxReceiveCount: 3` | Aisla los mensajes venenosos | Un archivo que siempre falla no bloquea la cola; queda para inspeccion |
| Secrets Manager | Credenciales fuera de la definicion de tarea | Rotacion sin redeploy |
| NAT Gateway | Salida a internet de las subnets privadas | Necesario para descargar imagenes y hablar con las APIs de AWS |

## Alarmas de CloudWatch propuestas

| Alarma | Umbral | Que indica |
|---|---|---|
| `DLQ > 0` | 1 mensaje | Hay archivos que fallan de forma sistematica |
| `ApproximateAgeOfOldestMessage` | > 5 min | El worker no da abasto o esta caido |
| `ALB 5xx` | > 1% de las peticiones | Degradacion de la API |
| `RDS CPU` | > 80% durante 5 min | La base necesita mas capacidad |
| Uploads en `PROCESSING` mas de 15 min | 1 | Worker muerto a mitad de un archivo (ver limitaciones del README) |

## Correspondencia con el entorno local

| Produccion | Local | Se cambia con |
|---|---|---|
| S3 | LocalStack S3 | `STORAGE_DRIVER=s3` + `AWS_ENDPOINT_URL=http://localhost:4566` |
| SQS + DLQ | LocalStack SQS + DLQ | `QUEUE_DRIVER=sqs` + `SQS_QUEUE_URL` |
| RDS PostgreSQL | PostgreSQL en Docker | `DATABASE_URL` |
| ECS api-service | `npm run dev` | — |
| ECS worker-service | `npm run worker` | — |
| Secrets Manager | archivo `.env` | — |

Sin Docker, el sistema tambien corre con `STORAGE_DRIVER=local` y `QUEUE_DRIVER=memory`:
los adaptadores se eligen por configuracion y el codigo de negocio no cambia.
