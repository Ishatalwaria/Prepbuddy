# Operating Systems Essentials

## Processes and threads
A process is a running program with its own address space; a thread is a unit of execution inside a process that shares its memory. Threads are cheaper to create and switch, but shared memory requires synchronisation. Context switching saves and restores CPU state and has a cost.

## CPU scheduling
Common algorithms: First-Come-First-Served, Shortest Job First (optimal average waiting time but needs burst estimates), Round Robin (time slices, good responsiveness), and priority scheduling (risk of starvation, solved by aging). Metrics include throughput, turnaround time, waiting time and response time.

## Synchronisation
A race condition happens when the result depends on the timing of concurrent access to shared data. Critical sections are protected with mutexes, semaphores (counting or binary) and monitors. Classic problems: producer–consumer, readers–writers, dining philosophers.

## Deadlocks
Deadlock requires four conditions at once: mutual exclusion, hold and wait, no preemption, and circular wait. Prevent it by breaking one condition (for example, acquiring locks in a global order), avoid it with the Banker's algorithm, or detect and recover.

## Memory management
Paging divides memory into fixed-size pages and frames, removing external fragmentation; a page table maps virtual to physical addresses, accelerated by the TLB. Virtual memory lets processes use more memory than physically available by swapping pages to disk. Page replacement algorithms include FIFO, LRU and Optimal. Thrashing occurs when the system spends more time swapping than executing.

## Files and I/O
File systems organise data into files and directories using structures like inodes. I/O can be blocking or non-blocking; interrupts and DMA let the CPU work while devices transfer data.
