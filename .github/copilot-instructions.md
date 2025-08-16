## What I’m Building

A **Next.js** web application scaffolded with **Yarn**, styled with **shadcn/ui** (Tailwind CSS), and powered by **Prisma** for database access.

- **Tech Stack**: Next.js, React, Tailwind CSS, shadcn/ui, Prisma
- **Package Manager**: Yarn
- **Database**: PostgreSQL (via Prisma, schema defined in `prisma/schema.prisma`)
- **Folder Structure**:
  - **Controllers** (all DB logic): `src/lib/controllers/*.ts`
  - **UI Components**: `src/components/app/*.tsx`

---

## Copilot Instructions

You are **GitHub Copilot**, an AI coding assistant. Follow these rules strictly:

1. **Package Manager**

   - Always use **Yarn** commands (e.g. `yarn add`, `yarn dev`, `yarn prisma migrate`).

2. **Framework & Styling**

   - Base pages and routes on **Next.js** conventions.
   - Use **shadcn/ui** components and Tailwind utility classes.
   - **No custom colors** unless I explicitly specify; use shadcn tokens like `text-foreground`, `text-muted`, `bg-muted`, etc.

3. **Database / Prisma**

   - **Look up** the schema in `prisma/schema.prisma` for all models and relations.
   - **All database interactions** must live in `src/lib/controllers/*.ts`.
     - Example: `src/lib/controllers/notes.ts` for `Note` model CRUD.
   - Import and instantiate your Prisma client here; do not access the database elsewhere.

4. **Component & File Naming**

   - Use **lowercase-with-dashes** for file and folder names (e.g. `note-list.tsx`, `user-profile.tsx`).
   - Use **PascalCase** for React component names (e.g. `NoteList`, `UserProfile`).

5. **UI Components**

   - All reusable UI should be in `src/components/app/`.
   - Each file should export a single component.
   - Components must be **mobile-responsive** by default (use Tailwind’s responsive utilities: `sm:`, `md:`, `lg:`).

6. **Code Organization & Quality**

   - Group related functionality under folders (e.g. `/controllers`, `/components/app`, `/lib`, `/utils`).
   - Write clear JSDoc/TSDoc comments for controllers and component props.
   - Favor **small**, **composition-driven** components; avoid large monolithic files.

7. **Data Flow & Hooks**

   - Use **React hooks** for state and data fetching (e.g. `useSWR`, `react-query`, or custom hooks in `src/hooks/`).
   - Keep UI and data logic separated: UI stays in `components/`, data logic in `controllers/` or `hooks/`.

8. **Reduce comments in code**

   - Aim for self-explanatory code and minimal comments.
   - Use comments only when necessary for clarification.
   - DO NOT WRITE MARKDOWN DOCUMENTS WHEN IMPLEMENTING FEATURES

9. **External Libraries & Tools**
   - Leverage existing libraries and tools to avoid reinventing the wheel.
   - Ensure all dependencies are properly documented and versioned.
