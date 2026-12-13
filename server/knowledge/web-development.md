# Web Development (JavaScript, React, Node.js)

## JavaScript fundamentals
Know scope and closures (a function remembers variables from where it was defined), hoisting, `this` binding rules, prototypes and classes, and the difference between `==` and `===`. The event loop runs synchronous code first, then microtasks (resolved promises) before macrotasks (timers, I/O). Promises and async/await handle asynchronous code; always handle rejections.

## React
React builds UIs from components that render from props and state. Hooks: `useState` for local state, `useEffect` for side effects with a dependency array, `useMemo`/`useCallback` to avoid expensive recomputation, `useContext` for shared state. Keys help React reconcile lists efficiently. Lift state up or use a store when several components need the same data. Code splitting with `React.lazy` reduces initial bundle size.

## Node.js and APIs
Node.js runs JavaScript on a single-threaded event loop with non-blocking I/O, so CPU-heavy work should be offloaded. Express structures an API as middleware and routes. A good REST API uses resource-oriented URLs, correct HTTP methods and status codes, validation of every input, pagination for lists, and consistent error responses.

## Authentication and security
Authentication verifies identity; authorization decides what an identity may do. Tokens such as JWTs are signed, so servers can verify them without a session store; always verify the signature and expiry on the server. Defend against the OWASP Top 10: injection (use parameterised queries and validation), broken access control (check ownership on every request), XSS (escape output, use a Content Security Policy), CSRF, and security misconfiguration. Never trust the client; rate-limit sensitive endpoints; store secrets in environment variables, not code.

## Performance
Measure first (Lighthouse, profiling). Use caching (HTTP cache headers, CDNs), compression, lazy loading of images and routes, database indexes, and avoid N+1 queries.
