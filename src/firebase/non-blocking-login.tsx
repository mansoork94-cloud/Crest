'use client';
import {
  Auth, // Import Auth type for type hinting
  signInAnonymously,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { toast } from '@/hooks/use-toast';
import { FirebaseError } from 'firebase/app';

/** Initiate anonymous sign-in (non-blocking). */
export function initiateAnonymousSignIn(authInstance: Auth): void {
  // CRITICAL: Call signInAnonymously directly. Do NOT use 'await signInAnonymously(...)'.
  signInAnonymously(authInstance).catch((error: FirebaseError) => {
    toast({
      variant: 'destructive',
      title: 'Anonymous Sign In Failed',
      description: error.message || 'Could not sign in anonymously.',
    });
  });
  // Code continues immediately. Auth state change is handled by onAuthStateChanged listener.
}

/** Initiate email/password sign-up (non-blocking). */
export function initiateEmailSignUp(
  authInstance: Auth,
  email: string,
  password: string
): void {
  // CRITICAL: Call createUserWithEmailAndPassword directly. Do NOT use 'await createUserWithEmailAndPassword(...)'.
  createUserWithEmailAndPassword(authInstance, email, password).catch(
    (error: FirebaseError) => {
      let title = 'Sign Up Failed';
      let description = 'An unexpected error occurred.';
      switch (error.code) {
        case 'auth/email-already-in-use':
          description = 'This email is already associated with an account.';
          break;
        case 'auth/weak-password':
          description =
            'Password is too weak. It must be at least 6 characters long.';
          break;
        case 'auth/invalid-email':
          description = 'Please enter a valid email address.';
          break;
        default:
          description = error.message;
          break;
      }
      toast({
        variant: 'destructive',
        title,
        description,
      });
    }
  );
  // Code continues immediately. Auth state change is handled by onAuthStateChanged listener.
}

/** Initiate email/password sign-in (non-blocking). */
export function initiateEmailSignIn(
  authInstance: Auth,
  email: string,
  password: string
): void {
  // CRITICAL: Call signInWithEmailAndPassword directly. Do NOT use 'await signInWithEmailAndPassword(...)'.
  signInWithEmailAndPassword(authInstance, email, password).catch(
    (error: FirebaseError) => {
      let title = 'Sign In Failed';
      let description = 'An unexpected error occurred.';
      switch (error.code) {
        case 'auth/invalid-credential':
          description = 'Invalid email or password. Please try again.';
          break;
        case 'auth/user-not-found':
          description = 'No account found with this email.';
          break;
        case 'auth/wrong-password':
          description = 'Incorrect password. Please try again.';
          break;
        case 'auth/invalid-email':
          description = 'Please enter a valid email address.';
          break;
        default:
          description = error.message;
          break;
      }
      toast({
        variant: 'destructive',
        title,
        description,
      });
    }
  );
  // Code continues immediately. Auth state change is handled by onAuthStateChanged listener.
}

/** Initiate sign-out (non-blocking). */
export function initiateSignOut(authInstance: Auth): void {
  signOut(authInstance);
}
