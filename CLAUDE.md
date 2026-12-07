# Job Orchestrator — Project Notes

## Stack
- **Backend**: FastAPI + SQLAlchemy 2.0 + Alembic (SQLite default, PostgreSQL supported)
- **Frontend**: React + TypeScript + Vite + Tailwind CSS + Zustand
- **Auth**: JWT (HS256, 24h) via python-jose[cryptography]==3.3.0
- **Passwords**: passlib[bcrypt]==1.7.4 + bcrypt==4.0.1 (must stay pinned — bcrypt 5.x breaks passlib)

## Auth & Roles System (added Dec 2026)
- User.role is a plain String(64) — NOT an enum. Custom role names are stored directly.
- roles table stores permissions as JSON: { "jobs": { "read": true, "edit": true, "delete": false }, ... }
- 7 resources: jobs, workflows, executions, variables, schedules, users, settings
- admin role bypasses all permission checks (no DB row needed)
- GET /auth/permissions returns the current user permission map; frontend fetches on login and stores in Zustand
- check_permissions FastAPI dependency maps URL path to resource + HTTP method to action, then checks DB
- Default admin: username admin, password admin123 (seeded only if no users exist)

## Key Files Added
- backend/app/models/user.py — User ORM model
- backend/app/models/role.py — Role ORM model with DEFAULT_PERMISSIONS, VIEWER_PERMISSIONS
- backend/app/services/auth_service.py — JWT + bcrypt + seed_admin()
- backend/app/utils/dependencies.py — get_current_user, require_admin, check_permissions
- backend/app/api/v1/auth.py — POST /auth/login, GET /auth/me, GET /auth/permissions
- backend/app/api/v1/users.py — user CRUD (admin only)
- backend/app/api/v1/roles.py — role CRUD (admin only)
- backend/app/api/v1/router.py — all protected routes use _protected deps
- backend/alembic/versions/0006_users_and_roles.py — migration
- frontend/src/api/auth.ts, users.ts, roles.ts — API clients
- frontend/src/api/client.ts — axios Bearer token + 401 redirect to /login
- frontend/src/store/index.ts — token, user, permissions, setAuth, logout, setPermissions
- frontend/src/hooks/usePermissions.ts — useFetchPermissions(), useHasPermission(resource, action)
- frontend/src/pages/Login.tsx — login page
- frontend/src/pages/Users.tsx, UserForm.tsx — user management
- frontend/src/pages/Roles.tsx, RoleForm.tsx — role + permission matrix
- frontend/src/components/Layout/Layout.tsx — auth guard + useFetchPermissions
- frontend/src/components/Layout/Sidebar.tsx — Users/Roles links (admin only), Sign out
- frontend/src/App.tsx — /login route + users/roles routes

## Permission Gating on Pages
Jobs, Workflows, Variables, Schedules: edit/delete buttons disabled when user lacks permission
WorkflowEditor: canSave = name.trim().length > 0 && canEdit

## Running
Backend: cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload
Frontend: cd frontend && npm install && npm run dev

## Important Notes
- AUTO_MIGRATE=True — Alembic runs automatically on startup
- Alembic chain: 0001 -> 0002 -> 0003 -> 0004 -> 0005 -> 0006 (users+roles)
- WorkflowEditor opens in new tab (no Layout wrapper) — calls useFetchPermissions() directly
- bcrypt MUST be pinned to 4.0.1 in requirements.txt
- User.role must stay as String(64), never change back to SQLAlchemy enum
