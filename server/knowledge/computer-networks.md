# Computer Networks Essentials

## Layered models
The OSI model has seven layers (physical, data link, network, transport, session, presentation, application); the TCP/IP model collapses them into four (link, internet, transport, application). Each layer provides services to the one above.

## TCP vs UDP
TCP is connection-oriented and reliable: a three-way handshake (SYN, SYN-ACK, ACK), ordered delivery, retransmission, flow control (sliding window) and congestion control (slow start, congestion avoidance). UDP is connectionless and lightweight with no delivery guarantees, suiting video calls, gaming and DNS where speed matters more than reliability.

## What happens when you type a URL
The browser checks caches, resolves the domain via DNS, opens a TCP connection (and a TLS handshake for HTTPS), sends an HTTP request, receives the response, then parses HTML and fetches CSS, JavaScript and images, finally rendering the page.

## HTTP and the web
HTTP methods: GET (read, safe and idempotent), POST (create), PUT (replace, idempotent), PATCH (partial update), DELETE (idempotent). Status code families: 2xx success, 3xx redirection, 4xx client errors (400, 401 unauthenticated, 403 forbidden, 404, 429 too many requests), 5xx server errors. HTTPS uses TLS for encryption, integrity and server authentication via certificates. Cookies, sessions and tokens (such as JWTs) maintain state across stateless HTTP requests. CORS controls which origins a browser lets call an API.

## Addressing and routing
IP addresses identify hosts; subnets and CIDR notation group them. NAT lets many private addresses share one public address. Routers forward packets between networks; switches forward frames within a network using MAC addresses. ARP maps IP addresses to MAC addresses. DHCP assigns addresses automatically.
