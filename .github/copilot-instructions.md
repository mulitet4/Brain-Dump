# Brain Dump - Copilot Instructions

## Core Development Rules

- Always use **Yarn** commands exclusively for all dependencies, development, and Prisma migrations; never suggest `npm` or others.
- Follow **Next.js** conventions strictly for routing, server/client file naming, and API route structure.
- Use only **shadcn/ui components styled by Tailwind CSS** with official design tokens like `text-foreground`, `bg-muted`; do not add custom colors unless explicitly instructed.
- Place **all Prisma database logic in `src/lib/controllers/*.ts`**. Import and instantiate Prisma client here; never access database directly in components or pages.
- Name files as **lowercase-with-dashes** and React components as **PascalCase**; keep one component per file in `src/components/app/`.
- Components must be **mobile-responsive by default**, using Tailwind's responsive utilities like `sm:`, `md:`, `lg:`.
- Prefer single, self-contained large component files that encapsulate all related UI and logic together. Avoid excessive splitting into many small components to reduce complexity and keep context cohesive within one file.
- Use **React hooks (`useSWR`, `react-query`, or custom hooks in `src/hooks/`)** for data fetching and state; separate UI from data logic strictly.
- Write clear, concise **JSDoc/TSDoc comments** for controllers and component props; keep code self-explanatory otherwise with minimal comments.
- Organize codebase coherently into folders (`controllers`, `hooks`, `components`, `utils`) for maintainability and clarity.

## Data Architecture & Sync Philosophy

- **Database is the single source of truth.** The PostgreSQL database (via Prisma) is always authoritative **for authenticated users**.
- **Guest mode = offline mode.** Guest users (userId starts with "guest-") work entirely offline; data syncs when they sign in.
- **Offline storage (IndexedDB/Dexie) is a parallel cache**, not a pipeline. It exists for:
  - Instant UI responsiveness while fetching from server
  - Offline fallback when network is unavailable
  - Optimistic updates before server confirmation
  - **Full data storage for guest users**
- **Data flow pattern:**
  1. On load: Show cached data immediately → Fetch from server (if authenticated + online) → Update cache with server data
  2. On save: Update cache optimistically → Send to server (if authenticated + online) → Confirm or rollback based on response
  3. On conflict: Server data wins, merge if possible
  4. **Guest sign-in**: Transfer all guest data ownership → Sync to server → Remove guest ID
- **Stores (`src/lib/stores/*.ts`)** manage UI state and coordinate between offline cache and server API
- **Controllers (`src/lib/controllers/*.ts`)** handle direct database operations (server-side) and offline DB operations (client-side)
- **Never treat offline DB as the primary data source** - always sync with server when online **and authenticated**
- **Always check `isAuthenticated()` before server API calls** - skip for guest users

## Unified Data Model

- **Notes table is the unified store** for multiple content types via `type` field:
  - `NOTE` - Regular notes
  - `JOURNAL` - Daily journal entries (one per user per day)
  - `TODO` - Daily tasks (one set per user per day)
  - `VOICE_NOTE` - Voice recordings with transcriptions
- Use `date` field (YYYY-MM-DD) for date-based entries (journal, todos)
- Use `metadata` JSON field for type-specific data (mood for journal, task list for todos)

## UI/UX Principles

- **Don't change existing UI without explicit instruction.** When adding features, integrate them into the existing design.
- Keep interfaces clean and minimal - avoid feature bloat
- Mobile-first, accessible UI with semantic HTML

## Development Practices

- **Before implementing anything new, always check for existing code, libraries, or utilities** in your project or publicly documented solutions to avoid reinventing the wheel.
- Always **consult official, up-to-date documentation** (Next.js, Prisma, shadcn/ui, Yarn) before extending or modifying library usage.
- Don't use hacks, shortcuts, or unstructured code; prioritize maintainability, readability, and conventions.
- Start prompts by stating a **high-level goal or outcome**, then break tasks into stepwise instructions to guide structured coding.
- Prompt Copilot to generate **type-safe interfaces, prop types, and tests** along with new functions or components to enhance code robustness.
- Review Copilot suggestions carefully for security, correctness, readability, and maintainability before acceptance.

## Documentation Policy

**CRITICAL**: Never create new documentation files. Only update existing documentation in `.github/` directory.

- **Do NOT** create new markdown files for features, refactors, or summaries
- **Do NOT** create standalone documentation like `FEATURE_NAME.md` or `MODULE_REFACTOR.md`
- **DO** update existing docs: `ARCHITECTURE.md`, `SYNC_DEVELOPER_GUIDE.md`, `copilot-instructions.md`
- **DO** add sections to existing documentation when documenting new features
- **Exception**: Only create new docs when explicitly requested by the user

When documenting changes:

1. Update `ARCHITECTURE.md` for architectural changes
2. Update `SYNC_DEVELOPER_GUIDE.md` for sync pattern changes
3. Update this file for development practice changes
4. Keep documentation concise and integrated with existing content
