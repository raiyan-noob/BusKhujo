# BusKhujo — Data Model Index

> **Canonical Database Specification (Updated per Architecture Decision):**  
> Per project constraint, **MongoDB 7+** (official `mongodb` Node.js driver on a replica set) is the sole database engine for BusKhujo.

The initial Phase 1 draft schema has been expanded into the complete 17-collection database architecture, Mermaid ER diagram, and data dictionary in `docs/database/`:

- **Database Architecture, Concurrency, Transactions & Retention:** [DATABASE_DESIGN.md](./database/DATABASE_DESIGN.md)
- **Complete Entity Relationship Diagram (Mermaid):** [ER_DIAGRAM.md](./database/ER_DIAGRAM.md)
- **Full Collection & Index Data Dictionary:** [DATA_DICTIONARY.md](./database/DATA_DICTIONARY.md)

*(Refer to those three files as the single source of truth for all collections, `$jsonSchema` / plain-JS boundary validations, partial unique indexes, and MongoDB multi-document transaction flows.)*
