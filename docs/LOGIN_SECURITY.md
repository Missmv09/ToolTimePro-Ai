# Login security

| Who | Second step | Where it is checked |
|---|---|---|
| Platform admin (`/admin`) | Authenticator app, required | `verifyPlatformAdmin` (the `aal2` claim) on every admin route |
| Owners, admins, workers | Text code, when turned on in Settings | `/api/auth/2fa/check-device` after every sign-in (password, worker login, Google, email links), and `session_allowed()` in the database |

- **Accounts turned off** on the team page lose their sessions at once and cannot
  sign in until they are turned back on (`sync_account_access`).
- **First passwords** we email must be replaced at the first sign-in.
- **E2E accounts** must keep text codes off.

## An admin lost their authenticator

In the Supabase dashboard for that project, open **Authentication > Users**, pick
the person and remove their MFA factor. The next visit to `/admin` sets up a new one.

## An owner lost the phone that gets text codes

After confirming who they are, run in the SQL editor:

```sql
UPDATE users SET two_fa_enabled = false, two_fa_phone = NULL WHERE email = 'owner@example.com';
```
