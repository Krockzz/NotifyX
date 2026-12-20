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

NotifyX is a multi-tenant, event-driven **Notification-as-a-Service (NaaS)** platform designed to decouple notification delivery from core application business logic.

It provides centralized infrastructure for managing and delivering notifications across multiple communication channels while handling asynchronous processing, delivery failures, retries, stale-work recovery, and lifecycle tracking. Client applications trigger notifications by emitting business events without building or maintaining their own delivery pipeline.

### Why NotifyX?

Building notification delivery inside every application introduces recurring systems challenges:

- **Tight Coupling:** Notification logic becomes mixed into core business workflows.
- **Infrastructure Duplication:** Each service has to reimplement provider integrations, templates, retries, and queue handling.
- **Reliability Gaps:** Transient provider errors, duplicate deliveries, and worker crashes require careful coordination.
- **Latency & Scalability Limits:** Synchronous notification calls slow down request paths and limit throughput.
- **Limited Observability:** Tracking attempts, failures, and delivery states across tenants becomes fragmented.

NotifyX centralizes these concerns into a dedicated, asynchronous processing pipeline.

---

## Key Features

### Core Platform

- **Multi-Tenant Architecture:** Shared notification infrastructure with application-level configuration and isolation.
- **Event-Driven Processing:** Asynchronous event pipelines that decouple business operations from delivery.
- **Configurable Notifications:** Event-based rules with customizable templates and target channels.
- **Multi-Channel Delivery:** Dedicated processing across Email, SMS, and Push channels.

### Reliability & Fault Tolerance

- **Transactional Outbox Pattern:** Persists outbox records alongside state changes in PostgreSQL for reliable publishing to Kafka.
- **Per-Entity Event Ordering:** Uses Kafka partitioning and entity-based message keys to preserve ordering.
- **Delivery Attempt Management:** Tracks individual attempts and uses atomic claiming to prevent concurrent duplicate work.
- **Automated Retry Mechanism:** Handles transient delivery failures with configurable retry policies and scheduled retries.
- **Stale Processing Recovery:** Detects and recovers abandoned outbox records and stuck delivery attempts.
- **Dead Letter Queue (DLQ):** Isolates notifications that exhaust retry limits for inspection and handling.

### Observability & Management

- **Notification Lifecycle Tracking:** Tracks notification processing and delivery states end to end.
- **Audit Logging:** Maintains a chronological audit trail of lifecycle and delivery events.
- **Operational Dashboard:** Provides visibility into events, notifications, delivery attempts, and failures.

---

## System Architecture

NotifyX uses a layered, event-driven architecture that separates ingestion, persistence, messaging, worker processing, and external delivery.

![NotifyX High-Level Architecture](./images/HLD2.png)

### Architecture Layers

| Layer | Responsibility |
|---|---|
| **Client Layer** | Client applications and dashboards that publish events and inspect notification activity. |
| **API / Ingestion Layer** | Handles incoming requests, API authentication, event validation, and configuration resolution. |
| **Persistence Layer** | Stores tenant/application data, raw events, notifications, delivery attempts, outbox records, and DLQ state in PostgreSQL. |
| **Messaging Layer** | Uses Apache Kafka to route events and channel jobs asynchronously across consumers. |
| **Processing Layer** | Runs event processors, channel workers, retry scheduling, stale-claim recovery, and DLQ handling. |
| **External Providers** | Integrates with external Email, SMS, and Push providers to perform final delivery. |

---


## Core Event Processing Workflow

NotifyX follows an asynchronous, event-driven processing model that transforms incoming business events into channel-specific notifications.

The workflow separates event ingestion from notification delivery, allowing the platform to process notification workloads independently while maintaining reliable event processing and delivery tracking.

### Event Processing Lifecycle

The following diagram illustrates how an event travels through NotifyX, from initial ingestion to notification delivery.
![NotifyX Event Processing Workflow](./images/workflow2.png)

### Processing Steps

1. **Event Ingestion:** Client applications submit business events through the NotifyX API.

2. **Event Persistence:** Incoming events are validated and persisted in PostgreSQL before being published to Kafka.

3. **Event Processing:** The Event Process Worker consumes events from the `naas-events` topic and generates the corresponding notification records.

4. **Outbox Creation:** Notification delivery events are persisted as Outbox records alongside their corresponding notification records.

5. **Channel Publishing:** The Outbox Publisher publishes pending Outbox records to the appropriate Kafka channel topics.

6. **Channel Processing:** Dedicated Email, SMS, and Push workers consume messages from their respective topics and handle notification delivery through external providers.

7. **Delivery Tracking:** Notification statuses, delivery attempts, and audit records are updated throughout the processing lifecycle.

---

---

## Technology Stack

| Category | Technology | Purpose |
|---|---|---|
| Runtime | Node.js | Server-side JavaScript execution |
| Language | JavaScript (ES Modules) | Application and worker implementation |
| API Framework | Express.js | REST API endpoints and middleware |
| Database | PostgreSQL | Relational persistence for events, outbox, notifications, and attempts |
| ORM | Prisma | Schema management, queries, and database transactions |
| Message Broker | Apache Kafka | Asynchronous event streaming and topic partitioning |
| Kafka Client | KafkaJS | Producer and consumer integration |
| Infrastructure | Docker | Local container orchestration for dependencies |

---

## Getting Started

### Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- **Docker** and **Docker Compose**
- **PostgreSQL** instance reachable via `DATABASE_URL`

### 1. Clone and Install

```bash
git clone <YOUR_REPOSITORY_URL>
cd notification-service
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your PostgreSQL connection string, auth/API secrets, Kafka broker config, and provider credentials:

```bash
cp .env.example .env
```

> **Note:** Never commit `.env` or real secrets/API keys to version control.

### 3. Start Infrastructure

Start Apache Kafka with Docker Compose and verify the container status:

```bash
docker compose up -d kafka
docker ps
```

### 4. Initialize the Database

Generate the Prisma client and apply migrations:

```bash
npx prisma generate
npx prisma migrate deploy
```

### 5. Run the Application & Background Workers

Start each process in its own terminal from the project root (verify exact script names in `package.json`):

```bash
# API Server
npm run dev

# Event Consumer / Processor
npm run consumer

# Outbox Publisher
npm run Out

# Notification Channel Workers
npm run Worker

# Retry Scheduler
npm run retryScheduler

# Stale Worker Claim Recovery
npm run WorkerRecovery
```


## API Integration

NotifyX exposes a REST API that allows client applications to publish business events without handling notification delivery themselves.

### Authentication

Every request to the event ingestion endpoint must include a valid NotifyX API key in the Authorization header.

```http
Authorization: Bearer YOUR_NOTIFYX_API_KEY
```

API keys are generated through the NotifyX dashboard and are associated with a registered application.

### Publish an Event

Client applications can publish business events using the following endpoint:

| Method | Endpoint |
|---|---|
| POST | `/api/v1/events` |

**Request Headers**

```http
Content-Type: application/json
Authorization: Bearer YOUR_NOTIFYX_API_KEY
```

**Request Body**

```json
{
  "eventCode": "ORDER_CREATED",
  "payload": {
    "orderId": "order_700",
    "customerId": "user_123",
    "amount": 2499
  }
}
```

- `eventCode`: Identifies the registered event type.
- `payload`: Contains the business data associated with the event.

NotifyX uses the registered event configuration to determine the applicable notification channels and processing rules. The application identifier is derived from the API key.

### Example Integration

Client applications can publish events using standard HTTP requests.

```javascript
const response = await fetch(
  "http://localhost:5000/api/v1/events",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.NOTIFYX_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      eventCode: "ORDER_CREATED",
      payload: {
        orderId: "order_700",
        customerId: "user_123",
        amount: 2499
      }
    })
  }
);

const result = await response.json();

console.log(result);
```

### Response

A successfully accepted event returns HTTP `201 Created`.

```json
{
  "statusCode": 201,
  "data": {
    // Created event details
  },
  "message": "Event created successfully",
  "success": true
}
```

### Error Handling

The API returns appropriate HTTP error responses when authentication or event validation fails.

| Status Code | Description |
|---|---|
| `400 Bad Request` | Invalid or missing event payload |
| `401 Unauthorized` | Missing, invalid, revoked, or expired API key |
| `403 Forbidden` | Application is inactive |
| `404 Not Found` | Event type is not registered or active |



---

## SDK Integration

NotifyX provides an official Node.js SDK that enables applications to integrate with the platform and publish business events through a simple, developer-friendly interface.

The SDK abstracts the underlying HTTP requests and API key authentication, allowing developers to focus on publishing application events rather than managing notification infrastructure.

### Example

```bash
npm install @bitsage03/notifyx
```

```javascript
import { NotifyX } from "@bitsage03/notifyx";

const notifyx = new NotifyX({
  apiKey: process.env.NOTIFYX_API_KEY,
});

await notifyx.publishEvent({
  eventCode: "ORDER_CREATED",
  payload: {
    orderId: "order_700",
    amount: 3499,
    currency: "INR",
  },
});
```

Once an event is accepted, NotifyX takes care of the subsequent event-processing and notification-delivery workflow.

### SDK Capabilities

- **Simple Event Publishing:** Publish application events using `publishEvent()`.
- **Automatic Authentication:** Handles API key authentication through Bearer tokens.
- **Configurable API Endpoint:** Supports custom NotifyX API base URLs.
- **Structured Error Handling:** Provides `NotifyXError` for handling API, validation, and network errors.
- **Lightweight Integration:** Uses the native Node.js Fetch API without additional runtime dependencies.

For complete installation instructions, configuration options, API reference, and usage examples, visit the official SDK repository:

**[NotifyX Node.js SDK](https://github.com/Krockzz/notifyx-node)**

---



