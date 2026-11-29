export const GOOGLE_FORMS_SCOPES = [
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
];

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const FALLBACK_GOOGLE_OAUTH_CLIENT_ID =
  '1047091652964-ri4ro1fdr7p1snurq4sonpf069d3912f.apps.googleusercontent.com';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback?: (error: { type?: string; message?: string }) => void;
      }) => GoogleTokenClient;
    };
  };
}

// Keep Google Workspace OAuth token strictly in memory (never localStorage/sessionStorage).
let cachedWorkspaceToken: string | null = null;
let gisLoadPromise: Promise<void> | null = null;

function resolveGoogleOAuthClientId(): string {
  const fromEnv = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim();
  return fromEnv || FALLBACK_GOOGLE_OAUTH_CLIENT_ID;
}

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in a browser.'));
  }

  const win = window as Window & { google?: GoogleAccountsGlobal };
  if (win.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }

  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Failed to load Google Identity Services script.'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceToken = null;
}

export async function requestGoogleFormsPermission(): Promise<string> {
  const clientId = resolveGoogleOAuthClientId();
  if (!clientId) {
    throw new Error('Google OAuth client ID is not configured.');
  }

  await loadGoogleIdentityScript();

  const win = window as Window & { google?: GoogleAccountsGlobal };
  const oauth2 = win.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google Identity Services OAuth2 client is unavailable.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_FORMS_SCOPES.join(' '),
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
                response.error ||
                'Could not obtain Google Forms permission. Please try again.',
            ),
          );
          return;
        }
        cachedWorkspaceToken = response.access_token;
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(
          new Error(
            err.message ||
              'Google Forms permission popup was closed or blocked. Please try again.',
          ),
        );
      },
    });

    client.requestAccessToken({ prompt: 'select_account' });
  });
}
