import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Emulator routing is opt-in and uses a demo project plus the default database.
 // The production Firebase configuration remains unchanged unless the explicit
 // VITE_FIREBASE_EMULATORS flag is enabled for local/CI end-to-end tests.
const useFirebaseEmulators = import.meta.env.VITE_FIREBASE_EMULATORS === 'true';
const emulatorProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-eldercare-e2e';
const appConfig = useFirebaseEmulators
  ? {
      ...firebaseConfig,
      projectId: emulatorProjectId,
      apiKey: 'fake-api-key',
      authDomain: 'localhost',
    }
  : firebaseConfig;
const databaseId = useFirebaseEmulators ? '(default)' : firebaseConfig.firestoreDatabaseId;

const isNewApp = getApps().length === 0;
const app = isNewApp ? initializeApp(appConfig) : getApp();

// App Check is opt-in until the web app is registered with reCAPTCHA Enterprise.
// Initialize before Auth/Firestore so Firebase SDK requests can carry App Check tokens.
const appCheckSiteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY?.trim();
export const appCheck = !useFirebaseEmulators && appCheckSiteKey
  ? initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  : null;

export const db = isNewApp
  ? initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      databaseId
    )
  : getFirestore(app, databaseId);

export const auth = getAuth(app);

if (useFirebaseEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreErrorMessage(
  error: unknown,
  fallback = 'Database request could not be completed.'
): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string') {
      const op = parsed.operationType ? ` during ${parsed.operationType}` : '';
      const target = parsed.path ? ` on "${parsed.path}"` : '';
      const verifiedHint =
        parsed.authInfo && parsed.authInfo.emailVerified === false
          ? ' Your Google account email must be verified to initialize a Care Circle.'
          : '';
      return `${parsed.error}${op}${target}.${verifiedHint}`.trim();
    }
  } catch {
    // Not JSON; return the raw error message below
  }

  return raw;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
