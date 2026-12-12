import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const DEFAULT_SUPABASE_URL = 'https://hmyznypyerpcoyksmouj.supabase.co';
export const EXPECTED_PROJECT_REF = 'hmyznypyerpcoyksmouj';

declare global {
  interface Window {
    UNSEEN_CONFIG?: {
      SUPABASE_URL?: string;
      SUPABASE_PUBLISHABLE_KEY?: string;
    };
  }
}

export interface SupabaseConfigStatus {
  isValid: boolean;
  url: string;
  errorMessage?: string;
}

const PLACEHOLDER_MARKERS = [
  'PASTE_YOUR_',
  'YOUR-PROJECT-ID',
  'YOUR_SUPABASE_',
  'REPLACE_WITH_',
];

function isPlaceholder(value: string): boolean {
  const upper = value.trim().toUpperCase();
  return !upper || PLACEHOLDER_MARKERS.some((marker) => upper.includes(marker));
}

function isServiceRoleJwt(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(atob(base64)) as { role?: string };
    return decoded.role === 'service_role';
  } catch {
    return false;
  }
}

function resolveSupabaseConfig(): {
  url: string;
  publishableKey: string;
  status: SupabaseConfigStatus;
} {
  const windowConfig =
    typeof window !== 'undefined' ? window.UNSEEN_CONFIG : undefined;

  const metaEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : undefined;

  const envUrl = metaEnv?.VITE_SUPABASE_URL?.trim() || '';
  const configUrl = windowConfig?.SUPABASE_URL?.trim() || '';

  const resolvedUrl =
    (!isPlaceholder(envUrl) && envUrl) ||
    (!isPlaceholder(configUrl) && configUrl) ||
    DEFAULT_SUPABASE_URL;

  const envKey =
    metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    metaEnv?.VITE_SUPABASE_ANON_KEY?.trim() ||
    '';
  const configKey = windowConfig?.SUPABASE_PUBLISHABLE_KEY?.trim() || '';

  const resolvedKey =
    (!isPlaceholder(envKey) && envKey) ||
    (!isPlaceholder(configKey) && configKey) ||
    '';

  try {
    const parsed = new URL(resolvedUrl);
    if (parsed.protocol !== 'https:') {
      return {
        url: resolvedUrl,
        publishableKey: '',
        status: {
          isValid: false,
          url: resolvedUrl,
          errorMessage:
            'Service URL configuration is invalid. Please contact the site administrator.',
        },
      };
    }
  } catch {
    return {
      url: resolvedUrl,
      publishableKey: '',
      status: {
        isValid: false,
        url: resolvedUrl,
        errorMessage:
          'Service URL configuration is invalid. Please contact the site administrator.',
      },
    };
  }

  if (!resolvedKey) {
    return {
      url: resolvedUrl,
      publishableKey: '',
      status: {
        isValid: false,
        url: resolvedUrl,
        errorMessage:
          'Service connection key is not configured yet. Please contact the site administrator.',
      },
    };
  }

  if (resolvedKey.startsWith('sb_secret_') || isServiceRoleJwt(resolvedKey)) {
    return {
      url: resolvedUrl,
      publishableKey: '',
      status: {
        isValid: false,
        url: resolvedUrl,
        errorMessage:
          'Security restriction: a server-only secret key cannot be used in browser code.',
      },
    };
  }

  return {
    url: resolvedUrl,
    publishableKey: resolvedKey,
    status: {
      isValid: true,
      url: resolvedUrl,
    },
  };
}

const resolved = resolveSupabaseConfig();

export const supabaseConfigStatus: SupabaseConfigStatus = resolved.status;

/**
 * Single shared Supabase client instance used across registration, login,
 * email confirmation, password recovery, session management, and feedback submission.
 */
export const supabase: SupabaseClient | null = resolved.status.isValid
  ? createClient(resolved.url, resolved.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit',
      },
    })
  : null;
