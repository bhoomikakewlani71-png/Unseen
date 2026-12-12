import React from 'react';
import { AuthGate } from './components/AuthGate';
import { UnseenWebsite } from './components/UnseenWebsite';
import { AuthProvider, useAuth } from './context/AuthContext';

function AppRouter() {
  const { initializing, session, user, isRecoveryMode } = useAuth();

  if (initializing) {
    return (
      <div className="auth-loading-screen" role="status" aria-live="polite">
        <div className="auth-loading-card">
          <span className="brand">
            UNSEEN<span>.</span>
          </span>
          <p>Verifying your session...</p>
        </div>
      </div>
    );
  }

  if (!session || !user || isRecoveryMode) {
    return <AuthGate />;
  }

  return <UnseenWebsite />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
