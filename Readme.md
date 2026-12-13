
<div align="center">

# NotifyX

### Event-Driven Notification-as-a-Service Platform

**Reliable notification infrastructure for modern applications.**

[![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=node.js&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Apache Kafka](https://img.shields.io/badge/Apache%20Kafka-231F20?style=flat&logo=apachekafka&logoColor=white)](https://kafka.apache.org/)
[![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ESM-F7DF1E?style=flat&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

</div>

---

## Overview

NotifyX is a multi-tenant, event-driven **Notification-as-a-Service (NaaS)** platform designed to decouple notification delivery from application business logic.

It provides centralized infrastructure for managing and delivering notifications across multiple communication channels, while handling asynchronous processing, delivery failures, retries, and lifecycle tracking.

Applications can integrate with NotifyX to trigger notifications through business events without having to build and maintain their own notification delivery infrastructure.

### Why NotifyX?

Building notification infrastructure independently introduces several engineering challenges:

- **Tight Coupling:** Notification delivery logic becomes intertwined with core business operations.
- **Infrastructure Duplication:** Every application needs to implement provider integrations, templates, and delivery mechanisms.
- **Reliability Challenges:** Handling provider failures, retries, duplicate processing, and worker crashes requires additional infrastructure.
- **Scalability Constraints:** Synchronous notification processing can increase application latency and limit throughput.
- **Limited Observability:** Tracking delivery statuses, attempts, and failures across different applications becomes difficult.

NotifyX addresses these challenges through a centralized, asynchronous notification processing architecture.

## Key Features

### Core Platform

- **Multi-Tenant Architecture** — Shared notification infrastructure with application-level configuration.
- **Event-Driven Processing** — Asynchronous event processing that separates business operations from notification delivery.
- **Configurable Notifications** — Event-based notification configuration with customizable templates and delivery channels.
- **Multi-Channel Delivery** — Dedicated processing for Email, SMS, and Push Notifications.

### Reliability & Fault Tolerance

- **Transactional Outbox Pattern** — Reliable publishing of persisted downstream notification events to Kafka.
- **Per-Entity Event Ordering** — Kafka partitioning and entity-based message keys to preserve ordering within a topic.
- **Delivery Attempt Management** — Atomic claiming and tracking of individual delivery attempts.
- **Automated Retry Mechanism** — Scheduled retries for transient delivery failures.
- **Stale Processing Recovery** — Recovery of abandoned outbox records and delivery attempts.
- **Dead Letter Queue (DLQ)** — Isolation and management of notifications that exhaust retry attempts.

### Observability & Management

- **Notification Lifecycle Tracking** — Visibility into notification processing and delivery states.
- **Audit Logging** — Chronological records of notification lifecycle activities.
- **Operational Dashboard** — Centralized visibility into events, notifications, delivery attempts, and failures.

---


## System Architecture

NotifyX follows a layered, event-driven architecture designed to separate notification ingestion, persistence, asynchronous processing, and delivery.

The architecture enables client applications to interact with a centralized notification infrastructure while allowing individual components to operate independently.

### High-Level Architecture

The following diagram illustrates the overall architecture of NotifyX and the interaction between its major components.

![NotifyX High-Level Architecture](./images/HLD2.png)

### Architecture Components

| Layer | Responsibility |
|---|---|
| **Client Layer** | Applications that integrate with NotifyX to trigger notifications through business events. |
| **API / Ingestion Layer** | Handles incoming requests, event validation, configuration resolution, and notification generation. |
| **Persistence Layer** | Stores application data, events, notification records, delivery attempts, and outbox events. |
| **Messaging Layer** | Uses Apache Kafka to distribute notification events asynchronously across processing workers. |
| **Processing Layer** | Handles channel-specific delivery, retry scheduling, failure recovery, and dead-letter processing. |
| **External Providers** | Integrates with external services to deliver Email, SMS, and Push Notifications. |

---


## Core Event Processing Workflow

NotifyX follows an asynchronous, event-driven workflow to process incoming business events and deliver notifications through configured channels.

1. **Event Ingestion:** Client applications publish business events through the NotifyX REST API using API-key authentication.

2. **Event Persistence & Publishing:** NotifyX validates the incoming event, persists it in PostgreSQL, and publishes it to the `naas-events` Kafka topic.

3. **Event Processing:** An event processing worker consumes events from Kafka, resolves the application's notification configuration, and determines the required notification channels.

4. **Notification & Outbox Creation:** The worker creates the corresponding notification records and their `OutboxEvent` records within a single database transaction, ensuring both are persisted atomically.

5. **Outbox Publishing:** The outbox publisher retrieves pending records and publishes them to their respective Kafka channel topics.

6. **Notification Delivery:** Dedicated channel workers consume messages and deliver notifications through configured external providers.

7. **Lifecycle Tracking:** NotifyX tracks notification statuses, delivery attempts, and audit records throughout the delivery lifecycle.

## Technology Stack

NotifyX is built using a backend-focused technology stack designed for asynchronous event processing, persistent data management, and reliable notification delivery.

| Category | Technology | Purpose |
|---|---|---|
| Runtime | Node.js | Server-side JavaScript execution |
| Language | JavaScript (ES Modules) | Application development |
| Backend Framework | Express.js | REST API development and request handling |
| Database | PostgreSQL | Persistent storage for events, notifications, and delivery records |
| ORM | Prisma | Database access, schema management, and transactions |
| Message Broker | Apache Kafka | Asynchronous event distribution and message processing |
| Kafka Client | KafkaJS | Kafka producer and consumer integration |
| Containerization | Docker | Running local infrastructure services |


## Getting Started

Follow these steps to set up and run NotifyX locally.

### Prerequisites

Ensure the following tools are installed:

- Node.js (20 or later recommended)
- npm
- Docker and Docker Compose
- Access to a PostgreSQL database

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd notification-service
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root using `.env.example` as a reference.

```bash
cp .env.example .env
```

Configure the required database credentials, authentication secrets, Kafka settings, and notification provider credentials.

**Note:** Never commit your `.env` file or expose actual credentials in version control.

### 4. Start Infrastructure Services

NotifyX uses Apache Kafka for asynchronous event processing.

Start Kafka using Docker Compose:

```bash
docker compose up -d kafka
```

Verify that the Kafka container is running:

```bash
docker ps
```

### 5. Set Up the Database

Generate the Prisma Client:

```bash
npx prisma generate
```

Apply the existing database migrations:

```bash
npx prisma migrate deploy
```

Ensure that your PostgreSQL database is accessible through the configured `DATABASE_URL`.

### 6. Start NotifyX Services

Run each service in a separate terminal from the project root.

**API Server**
```bash
npm run dev
```

**Event Consumer**
```bash
npm run consumer
```

**Notification Workers**
```bash
npm run Worker
```

**Worker Recovery**
```bash
npm run WorkerRecovery
```

**Retry Scheduler**
```bash
npm run retryScheduler
```

**Outbox Publisher**
```bash
npm run Out
```

### 7. Run Tests

Execute the configured test suite:

```bash
npm test
```


