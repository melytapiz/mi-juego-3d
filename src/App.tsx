/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Component, createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { subscribeAuthState, subscribeLeaderboardTop, type LeaderboardEntryPayload } from './firebase';

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  leaderboard: LeaderboardEntryPayload[];
}

const FirebaseContext = createContext<FirebaseContextValue>({
  authReady: false,
  user: null,
  leaderboard: [],
});

export function useFirebase() {
  return useContext(FirebaseContext);
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryPayload[]>([]);

  useEffect(() => {
    const unsubscribe = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setLeaderboard([]);
      return undefined;
    }
    return subscribeLeaderboardTop(authReady, user, setLeaderboard);
  }, [authReady, user]);

  return (
    <FirebaseContext.Provider value={{ authReady, user, leaderboard }}>
      {children}
    </FirebaseContext.Provider>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {this.state.message}
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <div></div>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
