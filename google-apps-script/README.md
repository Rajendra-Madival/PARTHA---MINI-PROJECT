# PARTHA — Google Form → automatic account creation

When a student or alumnus submits the Google Form, a Google Apps Script calls the
PARTHA backend and **creates their account automatically**.

- **Initial password = the applicant's USN** (the value they typed in the USN field).
- On first login, PARTHA **forces them to set a new password** before they can continue.
- Re-submitting the same USN/email never creates a duplicate (the backend is idempotent).

## 1. Backend configuration (one-time)

Add these to the server `.env` (already gitignored):

```
APPS_SCRIPT_SECRET=<a long random string, e.g. 48+ chars>
AUTH_SECRET=<another long random string, stable across restarts>
```

Restart the server after editing `.env`. The form endpoint is:

```
POST /api/public/form-register      (header: x-apps-script-secret: <APPS_SCRIPT_SECRET>)
```

The server must be reachable from Google's servers over HTTPS. For local testing,
expose it with a tunnel (e.g. `cloudflared tunnel` / `ngrok http 3000`) and put that
HTTPS URL in `PARTHA_BASE_URL`.

## 2. Build the Google Form

Create one form that works for both audiences. It must contain questions whose titles
include these keywords (matching is case-insensitive substring, tried in priority order):

| Field            | Title must contain            | Required |
| ---------------- | ----------------------------- | -------- |
| Role             | `student` **and** `alumni`    | optional — if absent, `CONFIG.DEFAULT_ROLE` is used |
| Full name        | `full name` or `name`         | yes |
| USN              | `usn` / `seat number`         | yes |
| Email            | `email`                       | yes |
| Branch           | `branch` / `department`       | recommended |
| Semester         | `semester`                    | students only |
| Graduation year  | `graduation year` / `batch`   | alumni only |
| Phone / WhatsApp | `contact number` / `phone`    | optional |

### Your current form (alumni-only)

Your form has **no Student/Alumni question** and uses `Department` and `Contact Number`,
so in `CONFIG` keep:

```js
DEFAULT_ROLE: 'alumni',
```

It maps like this:

| Your question                         | Maps to        |
| ------------------------------------- | -------------- |
| Email *                               | `email`        |
| 1. Full name *                        | `name`         |
| 2. Graduation year *                  | `graduationYear` |
| 3. Department *                       | `branch`       |
| 4. University Seat Number (USN) *     | `usn` (= initial password) |
| 5. Contact Number *                   | `phone`        |
| 6. Current professional status *      | (ignored)      |

## Troubleshooting — "the form is not working"

Work through these in order; the first two are the usual causes.

1. **The Apps Script is not attached to *this* form.**
   Each Google Form has its own script. Open *this* form → **⋮ → Script editor**,
   paste `Code.gs`, and run `setupTriggers` once. A script on a different form does nothing.

2. **The backend is not reachable from Google (localhost problem).**
   Apps Script runs on Google's servers, so `PARTHA_BASE_URL` must be a **public HTTPS URL**,
   not `http://localhost:3000`. Either deploy the server, or expose it temporarily:
   `cloudflared tunnel --url http://localhost:3000` (or `ngrok http 3000`) and put the
   printed `https://…` URL in `PARTHA_BASE_URL` (no trailing slash).

3. **`APPS_SCRIPT_SECRET` mismatch.**
   The value in `CONFIG.APPS_SCRIPT_SECRET` must be byte-for-byte identical to
   `APPS_SCRIPT_SECRET` in the server `.env`. If the server was started before you added
   it, restart the server. A mismatch returns `401 Unauthorized form registration`.

4. **Field titles don't match the keywords.**
   In the editor, open **Executions** and read the logged error. If you see
   `Missing required field (name/email/USN)`, rename the form question or extend the
   keyword list in `answer(...)`. `Department` and `Contact Number` are already handled.

5. **Confirm the whole chain.**
   Submit the form → check **Executions** for
   `PARTHA register result: {"created":true,...}` → in PARTHA sign in with the USN
   (password = USN) → you'll be forced to set a new password.

6. **Emails collected automatically.**
   Your form's first `Email *` question is read as the account email; the script also
   falls back to the respondent's Google email if that field is ever empty.

## 3. Wire up the Apps Script

1. Open the form → **⋮ → Script editor**.
2. Paste the contents of [`Code.gs`](./Code.gs).
3. Edit `CONFIG`:
   - `PARTHA_BASE_URL` → your public HTTPS backend URL (no trailing slash).
   - `APPS_SCRIPT_SECRET` → the exact same value as the server `.env`.
4. Run **`setupTriggers`** once and approve the permissions prompt.
5. Submit the form once and check **Executions / Logs** for
   `PARTHA register result: {"created":true,...}`.

## 4. What the user experiences

1. They fill the Google Form.
2. Account is created instantly (password = USN).
3. They open PARTHA → sign in with **USN + USN-as-password**.
4. PARTHA shows the **Set a new password** screen; they can't continue until they change it.
5. Alumni accounts start in the **pending verification** queue for admin approval.