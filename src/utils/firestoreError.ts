import { auth } from '../lib/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export const buildFirestoreErrorInfo = (
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo => {
  const currentUser = auth.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData.map(provider => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL
        })) || []
    },
    operationType,
    path
  };
};

export const formatFirestoreErrorMessage = (
  error: unknown,
  fallbackMessage = 'A Firestore permission or connection error occurred.'
): string => {
  const raw = error instanceof Error ? error.message : String(error || '');
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const normalized = `${code} ${raw}`.toLowerCase();

  if (
    normalized.includes('permission-denied') ||
    normalized.includes('missing or insufficient permissions')
  ) {
    return 'Missing or insufficient permissions for this action. Verify you are a member with the required role and that the latest Firestore rules are deployed to sec-idealab.';
  }

  if (normalized.includes('failed-precondition') || normalized.includes('requires an index')) {
    return 'A required Firestore index for Desk group discovery has not been deployed yet. Deploy firestore.indexes.json to Firebase project sec-idealab.';
  }

  if (normalized.includes('unavailable') || normalized.includes('client is offline')) {
    return 'Unable to reach Firestore right now. Check your network connection and retry.';
  }

  return raw || fallbackMessage;
};

export const handleFirestoreError = (
  error: unknown,
  operationType: OperationType,
  path: string | null,
  options?: {
    fallbackMessage?: string;
    throwFormatted?: boolean;
  }
): string => {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(errInfo));
  const friendly = formatFirestoreErrorMessage(error, options?.fallbackMessage);
  if (options?.throwFormatted) {
    throw new Error(friendly);
  }
  return friendly;
};
