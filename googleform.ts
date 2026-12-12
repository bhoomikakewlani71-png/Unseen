import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Store Workspace access token strictly in memory (never in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export function initGoogleWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleForms(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google sign-in completed, but no Google Forms access token was returned. Please grant Google Forms permission and try again.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleForms(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export interface GoogleFormQuestion {
  questionId: string;
  title: string;
}

export interface GoogleFormAnswerRow {
  responseId: string;
  submittedAt: string;
  answersByQuestionId: Record<string, string>;
}

export interface GoogleFormDataset {
  formId: string;
  title: string;
  questions: GoogleFormQuestion[];
  responses: GoogleFormAnswerRow[];
}

export function extractGoogleFormId(rawInput: string): {
  formId: string | null;
  error?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      formId: null,
      error: 'Please enter your Google Form ID or Google Forms editor link.',
    };
  }

  // Public responder links (forms.gle/... or /forms/d/e/1FAIpQL...) cannot be read via Forms API
  if (/forms\.gle\//i.test(trimmed) || /\/forms\/d\/e\//i.test(trimmed)) {
    return {
      formId: null,
      error:
        'This is a public responder link (forms.gle or /d/e/...). Open your Google Form in edit mode and paste the /forms/d/<FORM_ID>/edit link, or export Responses (.csv) and use Import Historical CSV.',
    };
  }

  const urlMatch = trimmed.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch?.[1]) {
    return { formId: urlMatch[1] };
  }

  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) {
    return { formId: trimmed };
  }

  return {
    formId: null,
    error:
      'Could not read a valid Google Form ID. Paste the full Google Forms edit URL or the Form ID.',
  };
}

interface RawFormItem {
  title?: string;
  questionItem?: {
    question?: {
      questionId?: string;
    };
  };
  questionGroupItem?: {
    questions?: Array<{
      questionId?: string;
    }>;
  };
}

interface RawFormResponse {
  responseId?: string;
  lastSubmittedTime?: string;
  createTime?: string;
  answers?: Record<
    string,
    {
      textAnswers?: {
        answers?: Array<{ value?: string }>;
      };
    }
  >;
}

export async function fetchGoogleFormDataset(
  rawFormId: string,
  accessToken: string
): Promise<GoogleFormDataset> {
  const safeFormId = encodeURIComponent(rawFormId.trim());

  const formRes = await fetch(
    `https://forms.googleapis.com/v1/forms/${safeFormId}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!formRes.ok) {
    const errBody = await formRes.json().catch(() => null);
    const apiMessage =
      errBody &&
      typeof errBody === 'object' &&
      'error' in errBody &&
      typeof (errBody as { error?: { message?: string } }).error?.message === 'string'
        ? (errBody as { error: { message: string } }).error.message
        : '';

    if (formRes.status === 401 || formRes.status === 403) {
      throw new Error(
        apiMessage ||
          'Permission denied for this Google Form. Make sure you are signed in with the Google account that has view/edit access to the form.'
      );
    }
    if (formRes.status === 404) {
      throw new Error(
        'Google Form not found. Check that you pasted the Form ID from /forms/d/<FORM_ID>/edit.'
      );
    }
    throw new Error(apiMessage || `Unable to load Google Form (${formRes.status}).`);
  }

  const formJson = (await formRes.json()) as {
    formId?: string;
    info?: { title?: string; documentTitle?: string };
    items?: RawFormItem[];
  };

  const questions: GoogleFormQuestion[] = [];
  for (const item of formJson.items ?? []) {
    const title = (item.title || '').trim();
    if (item.questionItem?.question?.questionId) {
      questions.push({
        questionId: item.questionItem.question.questionId,
        title: title || 'Untitled question',
      });
    } else if (item.questionGroupItem?.questions) {
      for (const subQuestion of item.questionGroupItem.questions) {
        if (subQuestion.questionId) {
          questions.push({
            questionId: subQuestion.questionId,
            title: title || 'Group question',
          });
        }
      }
    }
  }

  const responses: GoogleFormAnswerRow[] = [];
  let pageToken: string | undefined;
  let pageCount = 0;

  do {
    const url = new URL(
      `https://forms.googleapis.com/v1/forms/${safeFormId}/responses`
    );
    url.searchParams.set('pageSize', '200');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const respRes = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!respRes.ok) {
      const errBody = await respRes.json().catch(() => null);
      const apiMessage =
        errBody &&
        typeof errBody === 'object' &&
        'error' in errBody &&
        typeof (errBody as { error?: { message?: string } }).error?.message ===
          'string'
          ? (errBody as { error: { message: string } }).error.message
          : '';
      throw new Error(
        apiMessage || `Unable to load Google Form responses (${respRes.status}).`
      );
    }

    const respJson = (await respRes.json()) as {
      responses?: RawFormResponse[];
      nextPageToken?: string;
    };

    for (const item of respJson.responses ?? []) {
      const answersByQuestionId: Record<string, string> = {};
      if (item.answers) {
        for (const [qid, answerObj] of Object.entries(item.answers)) {
          const values = (answerObj.textAnswers?.answers ?? [])
            .map((a) => (a.value ?? '').trim())
            .filter(Boolean);
          if (values.length > 0) {
            answersByQuestionId[qid] = values.join(', ');
          }
        }
      }

      responses.push({
        responseId: item.responseId || `resp_${responses.length}`,
        submittedAt: item.lastSubmittedTime || item.createTime || '',
        answersByQuestionId,
      });
    }

    pageToken = respJson.nextPageToken;
    pageCount += 1;
  } while (pageToken && pageCount < 5);

  return {
    formId: formJson.formId || rawFormId.trim(),
    title:
      formJson.info?.title?.trim() ||
      formJson.info?.documentTitle?.trim() ||
      'Connected Google Form',
    questions,
    responses,
  };
}
