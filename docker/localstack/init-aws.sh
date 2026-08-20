#!/bin/bash
# Se ejecuta automaticamente cuando LocalStack esta listo (hook ready.d).
# Crea el bucket S3 y las colas SQS (principal + DLQ con RedrivePolicy).
set -euo pipefail

BUCKET_NAME="${S3_BUCKET:-carbonbox-uploads}"
QUEUE_NAME="file-processing"
DLQ_NAME="file-processing-dlq"

# Idempotente: si el estado de LocalStack persiste, no debe abortar el init.
echo "[init-aws] creando bucket s3://${BUCKET_NAME}"
awslocal s3 mb "s3://${BUCKET_NAME}" 2>/dev/null || echo "[init-aws] el bucket ya existia"

echo "[init-aws] creando dead letter queue ${DLQ_NAME}"
awslocal sqs create-queue --queue-name "${DLQ_NAME}" >/dev/null

DLQ_URL=$(awslocal sqs get-queue-url --queue-name "${DLQ_NAME}" --query 'QueueUrl' --output text)
DLQ_ARN=$(awslocal sqs get-queue-attributes --queue-url "${DLQ_URL}" \
  --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)

echo "[init-aws] creando cola ${QUEUE_NAME} con redrive hacia ${DLQ_ARN}"
awslocal sqs create-queue --queue-name "${QUEUE_NAME}" --attributes "{
  \"VisibilityTimeout\": \"60\",
  \"MessageRetentionPeriod\": \"345600\",
  \"RedrivePolicy\": \"{\\\"deadLetterTargetArn\\\":\\\"${DLQ_ARN}\\\",\\\"maxReceiveCount\\\":\\\"3\\\"}\"
}"

echo "[init-aws] listo"
awslocal sqs list-queues
awslocal s3 ls
