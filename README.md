# BusKhujo

A production-oriented, full-stack intercity bus ticket aggregation and booking platform for Bangladesh (`BDT ৳`, `Asia/Dhaka` timezone, bilingual English & Bangla).

## Repository Structure

```text
BusKhujo/
├── docs/       # Approved PRD, Architecture, SRS, MongoDB Design, UX Wireframes, Security & QA specs
├── server/     # Express.js + BetterAuth + MongoDB API (Core scaffold initialized)
└── web/        # Next.js App Router + Tailwind + shadcn/ui JSX (Design system, EN/BN i18n, shell initialized)
```

## Documentation Baseline

- **Product & Architecture:** [PRD](docs/PRD.md) | [System Architecture](docs/ARCHITECTURE.md) | [Data Model Index](docs/DATA_MODEL.md)
- **Requirements:** [Software Requirements Specification (SRS)](docs/requirements/SRS.md)
- **Database (MongoDB):** [Database Design](docs/database/DATABASE_DESIGN.md) | [ER Diagram](docs/database/ER_DIAGRAM.md) | [Data Dictionary](docs/database/DATA_DICTIONARY.md)
- **UX & Design System:** [Design System](docs/design/DESIGN_SYSTEM.md) | [Passenger Wireframes](docs/design/WIREFRAMES_PASSENGER.md) | [Operator & Admin Wireframes](docs/design/WIREFRAMES_OPERATOR_ADMIN.md)
- **Security & QA:** [STRIDE Threat Model](docs/security/threat-model.md) | [Security Checklist](docs/security/security-checklist.md) | [Test Strategy](docs/testing/test-strategy.md) | [Test Cases](docs/testing/test-cases.md)
- **Planning:** [Implementation Roadmap](docs/planning/roadmap.md) | [Task Breakdown](docs/planning/tasks.md)

## Local Prerequisites (For Upcoming Implementation Milestones)

- **Node.js:** `24.x+` and **`npm`** `12.x+`
- **Git:** `2.x+`
- **Database:** MongoDB Replica Set (MongoDB Atlas M0+ or local `mongod --replSet rs0`) for multi-document ACID seat-locking transactions.

## Git & Commit Conventions

This repository uses trunk-based development (`main` + `feat/*`, `fix/*`, `docs/*` branches) and Conventional Commits (`docs(...)`, `feat(...)`, `fix(...)`, `test(...)`).
