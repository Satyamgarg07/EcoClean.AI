## AUTH TESTING PLAYBOOK

Step 1: MongoDB Verification
- Connect to Mongo, verify db.users has admin with bcrypt hash starting `$2b$`
- Verify unique index on users.email, index on login_attempts.identifier, TTL index on password_reset_tokens.expires_at

Step 2: API Testing (use REACT_APP_BACKEND_URL for e2e, not localhost)
- POST /api/auth/register {email, password, name, role} -> returns user + sets cookies
- POST /api/auth/login {email, password} -> sets access_token & refresh_token httpOnly cookies
- GET /api/auth/me with cookies -> returns user
- POST /api/auth/logout -> clears cookies
- POST /api/auth/refresh -> new access token
- Brute force: 5 failed logins on same email+ip = 15 min lockout (429)
- Admin seeded from env, roles: citizen/collector/admin

Frontend:
- AuthContext with 3 states (null=checking, user=auth, false=not auth)
- All axios calls use withCredentials: true
- Error rendering uses formatApiErrorDetail helper (handles 422 array)
