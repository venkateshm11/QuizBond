import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../services/firebase';
import {
  getOrCreateUserProfile,
  loginUser,
  logoutUser,
  registerUser,
  updateUserDisplayName,
} from '../services/authService';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (displayName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateName: (newName: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const loadedProfile = await getOrCreateUserProfile(firebaseUser);
          setProfile(loadedProfile);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Player',
            email: firebaseUser.email || '',
            createdAt: null,
            updatedAt: null,
            stats: {
              quizzesHosted: 0,
              quizzesParticipated: 0,
              totalQuestionsAnswered: 0,
              correctAnswers: 0,
            },
          });
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const signedInUser = await loginUser(email, password);
    const loadedProfile = await getOrCreateUserProfile(signedInUser);
    setUser(signedInUser);
    setProfile(loadedProfile);
  }, []);

  const signUp = useCallback(async (displayName: string, email: string, password: string) => {
    const newProfile = await registerUser(displayName, email, password);
    setProfile(newProfile);
  }, []);

  const signOut = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setProfile(null);
  }, []);

  const updateName = useCallback(
    async (newName: string) => {
      if (!user) return;
      const cleanName = await updateUserDisplayName(user.uid, newName);
      setProfile((prev) => (prev ? { ...prev, displayName: cleanName } : prev));
    },
    [user]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const loaded = await getOrCreateUserProfile(user);
    setProfile(loaded);
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        configured: isFirebaseConfigured,
        signIn,
        signUp,
        signOut,
        updateName,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
