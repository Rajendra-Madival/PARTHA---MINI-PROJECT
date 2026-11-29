/**
 * PARTHA — Google Form → Account auto-creation (Google Apps Script)
 * ------------------------------------------------------------------
 * When a senior/student submits the Google Form, this script creates their
 * PARTHA account automatically. The initial password is the applicant's USN;
 * the user is forced to change it on first login inside PARTHA.
 *
 * SETUP
 *  1. Open your Google Form → ⋮ menu → "Script editor".
 *  2. Paste this whole file, then fill in the two CONFIG values below.
 *  3. Run setupTriggers() once and authorize the permissions.
 *  4. Submit the form once to test (check View → Logs / Executions).
 *
 * The backend must be reachable at PARTHA_BASE_URL and have the same
 * APPS_SCRIPT_SECRET set in its environment (.env).
 */

const CONFIG = {
  // Public URL where the PARTHA server is hosted (no trailing slash).
  PARTHA_BASE_URL: 'https://your-partha-app.example.com',

  // Must match APPS_SCRIPT_SECRET in the server's .env exactly.
  APPS_SCRIPT_SECRET: 'REPLACE_WITH_A_LONG_RANDOM_SECRET',

  // Role to assign when the form has NO "Student or Alumni" question.
  // This form is alumni-only, so keep 'alumni'. Use 'student' for a student form.
  DEFAULT_ROLE: 'alumni',
};

const ENDPOINT = '/api/public/form-register';

/** Installs the on-form-submit trigger. Run this once from the editor. */
function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'onParthaFormSubmit') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('onParthaFormSubmit')
    .forForm(FormApp.getActiveForm())
    .onFormSubmit()
    .create();
  Logger.log('PARTHA trigger installed.');
}

/** Entry point invoked by the installable on-form-submit trigger. */
function onParthaFormSubmit(e) {
  try {
    if (!e || !e.response) {
      Logger.log('No form response in event.');
      return;
    }
    const result = registerFromResponse(e.response);
    Logger.log('PARTHA register result: ' + JSON.stringify(result));
  } catch (err) {
    Logger.log('PARTHA registration failed: ' + (err && err.stack ? err.stack : err));
  }
}

function registerFromResponse(response) {
  const payload = {
    role: detectRole(response),
    name: answer(response, ['full name', 'name']),
    email: answer(response, ['email', 'e-mail']),
    usn: answer(response, ['usn', 'seat number', 'registration number', 'reg number']),
    branch: answer(response, ['branch', 'department', 'dept', 'discipline']),
    semester: toNumber(answer(response, ['semester'])),
    graduationYear: toNumber(
      answer(response, ['graduation year', 'graduating year', 'graduation', 'batch', 'year']),
    ),
    phone: answer(response, ['contact number', 'contact', 'phone', 'whatsapp', 'mobile', 'number']),
  };

  if (!payload.name || !payload.email || !payload.usn) {
    throw new Error('Missing required field (name/email/USN): ' + JSON.stringify(payload));
  }

  const url = CONFIG.PARTHA_BASE_URL.replace(/\/+$/, '') + ENDPOINT;
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-apps-script-secret': CONFIG.APPS_SCRIPT_SECRET },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });

  const body = res.getContentText();
  if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
    throw new Error('Backend ' + res.getResponseCode() + ': ' + body);
  }
  return JSON.parse(body);
}

/**
 * Returns the first answer whose question title contains any keyword.
 * Keywords are tried in priority order (outer loop), so a specific keyword
 * like "contact number" wins over a generic one like "number".
 */
function answer(response, keywords) {
  const items = response.getItemResponses();
  for (let k = 0; k < keywords.length; k++) {
    for (let i = 0; i < items.length; i++) {
      const title = String(items[i].getItem().getTitle()).toLowerCase();
      if (title.indexOf(keywords[k]) !== -1) {
        return String(items[i].getResponseText() || '').trim();
      }
    }
  }
  return '';
}

/** Detects "student" vs "alumni" from a role question; falls back to CONFIG.DEFAULT_ROLE. */
function detectRole(response) {
  const items = response.getItemResponses();
  for (let i = 0; i < items.length; i++) {
    const title = String(items[i].getItem().getTitle()).toLowerCase();
    const isRoleQuestion =
      title.indexOf('student') !== -1 && title.indexOf('alumni') !== -1;
    if (isRoleQuestion) {
      const value = String(items[i].getResponseText() || '').toLowerCase();
      return value.indexOf('alumni') !== -1 ? 'alumni' : 'student';
    }
  }
  return CONFIG.DEFAULT_ROLE === 'student' ? 'student' : 'alumni';
}

function toNumber(value) {
  const n = parseInt(String(value || '').replace(/[^0-9]/g, ''), 10);
  return isNaN(n) ? undefined : n;
}