# Object-Oriented Programming and Software Design

## The four pillars
- **Encapsulation**: bundle data with the methods that operate on it and hide internal state behind a public interface.
- **Abstraction**: expose what an object does, not how it does it (interfaces, abstract classes).
- **Inheritance**: derive a class from another to reuse and extend behaviour. Prefer composition when the relationship is not truly "is-a".
- **Polymorphism**: one interface, many implementations: method overriding (runtime) and overloading (compile time).

## SOLID principles
Single Responsibility (one reason to change), Open/Closed (open for extension, closed for modification), Liskov Substitution (subtypes must be usable wherever the base type is), Interface Segregation (small focused interfaces), Dependency Inversion (depend on abstractions, not concrete classes). These make code easier to test and change.

## Common design patterns
Singleton (one shared instance; beware hidden global state), Factory (centralise object creation), Strategy (swap algorithms at runtime), Observer (publish/subscribe for events), Decorator (add behaviour without subclassing), Adapter (make incompatible interfaces work together), Repository (isolate data access from business logic).

## Clean code and testing
Write small functions with clear names, avoid duplication, handle errors explicitly, and keep side effects at the edges. Unit tests check single units in isolation; integration tests check components together; end-to-end tests check full user flows. Test-driven development writes the failing test first. Code reviews, linters and CI pipelines catch defects early.

## Low-level design questions
Typical exercises: parking lot, library management, elevator system, or a vending machine. Identify entities and their responsibilities, relationships, key methods, and how the design handles growth and edge cases.
