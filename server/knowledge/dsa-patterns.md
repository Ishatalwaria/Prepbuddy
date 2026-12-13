# Data Structures and Algorithms Patterns

## Talking through a coding problem
Restate the problem, ask about input size and edge cases, propose a brute-force solution with its complexity, then optimise. Explain time and space complexity in Big-O for your final solution and test it on a small example and an edge case (empty input, one element, duplicates, negative numbers).

## Core patterns
- **Two pointers**: sorted arrays, pair sums, removing duplicates, palindromes. Usually O(n) time, O(1) space.
- **Sliding window**: longest/shortest subarray or substring satisfying a condition; expand the right edge, shrink the left while the window is invalid.
- **Hashing**: hash maps and sets give O(1) average lookup for counting, deduplication and complement lookups (two-sum).
- **Binary search**: on sorted data or on the answer space ("minimum capacity that works"). Watch off-by-one errors and loop invariants.
- **Prefix sums**: range-sum queries and subarray-sum-equals-k in O(n).
- **Stack and monotonic stack**: matching brackets, next greater element, histogram problems.
- **Heaps (priority queues)**: top-k elements, merging k sorted lists, scheduling; O(log n) insert and pop.

## Trees and graphs
Use DFS (recursion or explicit stack) for exhaustive exploration, path problems and tree traversals (inorder, preorder, postorder). Use BFS (queue) for shortest paths in unweighted graphs and level-order traversal. Dijkstra's algorithm finds shortest paths with non-negative weights in O((V + E) log V). Topological sort orders tasks with dependencies in a DAG. Union-Find (disjoint set) answers connectivity questions nearly in O(1) amortised.

## Dynamic programming
DP applies when a problem has overlapping subproblems and optimal substructure. Define the state, the recurrence, the base cases and the order of evaluation. Start top-down with memoisation, then convert to a bottom-up table and reduce space if possible. Classic problems: climbing stairs, house robber, longest common subsequence, 0/1 knapsack, coin change, edit distance.

## Complexity cheat sheet
Array index O(1); hash map lookup O(1) average; balanced BST operations O(log n); sorting O(n log n); BFS/DFS O(V + E).
