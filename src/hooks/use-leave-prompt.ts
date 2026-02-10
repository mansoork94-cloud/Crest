'use client';
import { useEffect } from 'react';
import { useUnsavedChanges } from '@/context/unsaved-changes-context';

export function useLeavePrompt(isDirty: boolean) {
  const { setIsDirty } = useUnsavedChanges();

  useEffect(() => {
    setIsDirty(isDirty);
    
    return () => {
      setIsDirty(false);
    };
  }, [isDirty, setIsDirty]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        event.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);
}
