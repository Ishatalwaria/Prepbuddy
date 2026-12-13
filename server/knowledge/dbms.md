# Databases (DBMS) Essentials

## Relational fundamentals
A relational database stores data in tables with a fixed schema. Primary keys uniquely identify rows; foreign keys enforce relationships. SQL joins combine tables: INNER JOIN returns matching rows, LEFT JOIN keeps all rows from the left table, and so on. GROUP BY with aggregate functions summarises data; HAVING filters groups.

## Normalization
Normalization removes redundancy and update anomalies. 1NF requires atomic values; 2NF removes partial dependencies on a composite key; 3NF removes transitive dependencies; BCNF requires every determinant to be a candidate key. Denormalization deliberately reintroduces redundancy for read performance.

## Transactions and ACID
- **Atomicity**: all operations in a transaction succeed or none do.
- **Consistency**: transactions move the database between valid states.
- **Isolation**: concurrent transactions do not see each other's partial work. Isolation levels (read uncommitted, read committed, repeatable read, serializable) trade correctness against concurrency, and prevent dirty reads, non-repeatable reads and phantom reads to different degrees.
- **Durability**: committed data survives crashes, typically via a write-ahead log.

## Indexing
Indexes (usually B+ trees) speed up lookups and range queries at the cost of extra storage and slower writes. A composite index on (a, b) serves queries filtering on a, or on a and b, but not on b alone. Use EXPLAIN to check whether a query uses an index. Too many indexes hurt write-heavy workloads.

## SQL vs NoSQL
Relational databases suit structured data with relationships and strong consistency needs. NoSQL families include document stores (MongoDB), key-value stores (Redis), wide-column stores (Cassandra) and graph databases (Neo4j). Document databases offer flexible schemas and horizontal scaling; choose based on access patterns, consistency requirements and scale.

## Concurrency control
Locks (shared and exclusive) and multiversion concurrency control (MVCC) keep concurrent transactions isolated. Deadlocks occur when transactions wait on each other; databases detect them and abort one transaction.
