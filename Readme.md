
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

