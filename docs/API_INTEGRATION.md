# API integration

The client uses RTK Query through `src/lib/api/app-api.ts` and the shared cookie-aware base query. Requests are relative to the configured `/api/v1` base URL and include HTTP-only session cookies. The browser never connects directly to PostgreSQL/Neon.

## Implemented v1 endpoints

Use the running server's controller, DTO, service, and response types as the contract. The endpoint list below reflects the server code currently present; older handoff proposals are not implemented contracts.

| Workflow | Implemented endpoints | Client module |
|---|---|---|
| Authentication/session | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/change-password`, `GET/PATCH /auth/me` | `src/lib/api/auth/` |
| IT-admin users/departments | `GET /auth/users`, `POST /auth/users`, `GET /auth/departments`, `PATCH /users/:id` (name, role, or access) | `src/lib/api/users/`, `src/lib/api/auth/` |
| Department Head workspace | `GET /department/workspace`, `GET /department/employees`, `GET /department/assets` | `src/lib/api/department/` |
| Tickets | `GET/POST /tickets`, `GET/PATCH/DELETE /tickets/:id`, `POST /tickets/suggest`, `POST /tickets/:id/status`, `POST /tickets/:id/assign`, `POST /tickets/:id/comments` | `src/lib/api/tickets/` |
| Assets | `GET/POST /assets`, `GET/PATCH /assets/:id`, `POST /assets/:id/retire` | `src/lib/api/assets/` |
| Dashboard | `GET /dashboard/summary` | `src/lib/api/dashboard/` |

All private access, role checks, organization scoping, ownership, validation, and workflow transitions are enforced by the server. Client-side route guards only control navigation.

Authenticated-user responses include `isItAdmin`, derived by the server only when the user has the `DEPARTMENT_HEAD` role and is the current head of the department with code `IT`. This user can access both workspaces; other Department Heads do not receive IT Admin access. The entitlement follows the department's current head link and is not client- or user-editable.

`POST /auth/change-password` requires the authenticated user's `currentPassword` and a `newPassword` (8–128 characters). A successful change revokes all refresh sessions, invalidates the associated access tokens immediately, and clears the current session cookies; the user must sign in again on each device.

`PATCH /auth/me` updates the authenticated user's display name. IT Admins can update a user's display name and role through `PATCH /users/:id`; the server enforces organization scope and prevents changing the acting administrator's own role.

Asset lists are server-filtered and paginated (`q`, `type`, `condition`, `assignedToId`, `warrantyExpiringWithinDays`, `includeRetired`, `page`, and `pageSize`). Retired assets are excluded by default; explicitly request `condition=RETIRED` or `includeRetired=true` to query them. Asset details include server-persisted assignment history.

Department Head workspace responses are scoped to the signed-in user's organization and department. The workspace summary returns department identity and counts; employee and asset lists support server-side search and pagination. Department Heads may read department assets and tickets but cannot register, update, assign, or retire assets through the client.

Asset registration is restricted to Technicians and IT Admins. The client obtains available tags by asset type, sends the selected `assetTag`, and may send `assignedToId` for an IT-admin assignment. The server validates that the tag is available for the requested type and claims it atomically with asset creation. `customType` is persisted for `OTHER` assets. Optional `imageFile` uploads are limited to 10 MB; catalogue image/model URLs are returned when applicable.

For Employees, `GET /assets` returns only assets assigned to the authenticated user. Ticket creation accepts an optional `assetId`; the server verifies organization and employee-assignment access before linking it.

Asset assignment history uses the server `asset_assignments` table. This project does not use Prisma migration files. After reviewing `prisma/schema.prisma`, synchronize an environment with `pnpm prisma db push`; do not run `prisma migrate` for this project.

The dashboard summary provides ticket counts by status, 30-day resolution/category metrics, server-calculated overdue tickets and technician workloads, asset counts by type/condition, and warranties expiring within 30 days. Do not calculate SLA progress or policy values in the client.

## Gate passes and signatures

Follows the ITrack UI design (W14, D06/D06b, D07-D10, D17, D19). Endpoints live in `src/lib/api/gates/` and `src/lib/api/signatures/`.

| Step | Who | Endpoint |
| --- | --- | --- |
| Save, replace or remove my signature (PNG/JPEG, 4-6 digit PIN) | everyone | `GET/PUT/DELETE /me/signature` |
| Revoke someone's signature and PIN | IT Admin | `DELETE /users/:id/signature` |
| Devices I can put on a pass | everyone | `GET /gate-passes/my-assets` |
| Request a pass (several devices, purpose, dates, phone, returnable) | everyone | `POST /gate-passes` |
| List passes (own for Employee/Department Head, all for IT and Security) | everyone | `GET /gate-passes` |
| One pass with item lines and signature images (slip) | owner, IT, Security | `GET /gate-passes/:id` |
| Look up a tag to add an item | IT Admin, Technician | `GET /gate-passes/assets/lookup?tag=` |
| Edit items and approve with saved signature + PIN, or reject with a reason | IT Admin, Technician (not their own pass) | `PATCH /gate-passes/:id/review` |
| Person taking the items signs at handover (`APPROVED` -> `ISSUED`) | requester or IT | `POST /gate-passes/:id/handover` |
| Scan a tag at the gate: `CLEARED`, `RETURNING` or `NOT_CLEARED` | Security, IT Admin | `GET /gate-passes/gate-check?tag=` |
| Log exit after every item is ticked (`ISSUED` -> `EXITED`) | Security, IT Admin | `POST /gate-passes/:id/exit` |
| Check items back in; all back -> `RETURNED` | Security, IT | `POST /gate-passes/:id/return` |
| Log a stopped device | Security, IT Admin | `POST /gate-passes/stops` |
| Today's gate log, counts and overdue returns | Security, IT | `GET /gate-passes/gate-log?from=` |

The server enforces every role, ownership and state rule above; the client guards are navigation only. Signature images are snapshotted onto a pass when it is signed, so changing or removing a saved signature never alters a signed pass.

## Unsupported workflows

There are no confirmed v1 APIs for stock, 3D models, locations, SLA policy editing, audit events, notifications, or profile preferences. Do not define RTK Query endpoints or show fixture-backed interfaces for these resources. Their routes and navigation entries stay commented out in `src/router.tsx`; mark future work with `TODO(v2)` and restore it only after the server contract and persistence behavior exist.

Dashboard and report screens may use only the implemented dashboard, ticket, and asset endpoints. Do not infer SLA compliance, gate activity, or other server-owned values from client data.

## Client behavior

- Keep API request/response types next to their endpoint module and map server enums/fields at a typed boundary.
- Treat RTK Query as the owner of server state. Keep only transient form/view state locally.
- Restore the current user once when a protected route is loaded in a new browser page; do not recheck on ordinary client-side navigation. If the access session has expired, try the refresh cookie once before requiring sign-in.
- Represent loading, empty, validation, session-expired, and server-error states explicitly. Never fall back to demo data after a request fails.
- Wait for mutation success before showing confirmation; invalidate/refetch affected tags.
- The shared RTK Query request timeout is three minutes. This client-side limit cannot override a server, hosting, or proxy timeout.
- Ticket attachments are server-backed through the ticket attachment endpoints. The client should use the typed attachment API when a workflow exposes uploads; do not treat a local file picker or browser-only object URL as persisted data.
- Never put database URLs, passwords, signing keys, or other secrets in `VITE_*` variables, fixtures, tests, or agent instructions.
- Configure exact credentialed CORS origins on the server/deployment environment, not in client code.

For local development, copy `.env.example` to `.env.local`. Set `VITE_API_URL` to a backend origin, or use `VITE_API_BASE_URL=/api` (or `/api/v1`) when the frontend host proxies `/api` to the server. `VITE_API_BASE_URL` takes precedence; otherwise the client uses `VITE_API_URL`, then the deployed server default.
