# System Design Fundamentals

## How to approach a design question
1. Clarify functional requirements (what the system must do) and non-functional ones (scale, latency, availability, consistency, cost).
2. Estimate scale: users, requests per second, read/write ratio, storage growth.
3. Sketch a high-level design: clients, load balancer, stateless application servers, databases, caches, queues, object storage.
4. Deep-dive into one or two components the interviewer cares about.
5. Discuss bottlenecks, failure modes and trade-offs explicitly.

## Scaling building blocks
- **Load balancing** spreads traffic across stateless servers; keep session state in a shared store or tokens so any server can handle any request.
- **Caching** (Redis, CDN) cuts latency and database load. Discuss cache-aside vs write-through, TTLs, and invalidation, the hardest part.
- **Database scaling**: read replicas for read-heavy loads, indexing for query speed, sharding/partitioning by a key for write scale. Choose a shard key that spreads load evenly and avoids hot partitions.
- **Asynchronous processing**: message queues (Kafka, RabbitMQ, SQS) decouple producers from slow consumers, absorb spikes and enable retries.
- **Rate limiting** protects services: token bucket or sliding window, enforced per user or per IP, often at the API gateway.

## Consistency and availability
The CAP theorem says that during a network partition a distributed system must choose between consistency and availability. Many systems choose eventual consistency for availability (feeds, likes) and strong consistency where correctness matters (payments, inventory). Idempotency keys make retries safe for operations like payments or form submissions.

## Reliability and observability
Use health checks, timeouts, retries with exponential backoff, and circuit breakers to contain failures. Replicate data across zones and keep tested backups. Monitor with metrics (latency percentiles, error rate, saturation), structured logs and distributed tracing.

## Classic practice problems
URL shortener (hashing, key generation, redirects, analytics), chat system (WebSockets, message ordering, delivery receipts), news feed (fan-out on write vs read), rate limiter, file storage service, and a notification system.
