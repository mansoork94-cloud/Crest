'use client';

import React, { createContext, useContext, useState, ReactNode, useCallback, useRef } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface UnsavedChangesContextType {
  isDirty: boolean;
  setIsDirty: (isDirty: boolean) => void;
  showPrompt: (onConfirm: () => void) => void;
}

const UnsavedChangesContext = createContext<UnsavedChangesContextType | undefined>(undefined);

export function useUnsavedChanges() {
  const context = useContext(UnsavedChangesContext);
  if (!context) {
    throw new Error('useUnsavedChanges must be used within an UnsavedChangesProvider');
  }
  return context;
}

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [isDirty, setIsDirty] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const confirmCallbackRef = useRef<(() => void) | null>(null);

  const showPrompt = useCallback((onConfirm: () => void) => {
    confirmCallbackRef.current = onConfirm;
    setShowDialog(true);
  }, []);

  const handleConfirm = () => {
    setShowDialog(false);
    if (confirmCallbackRef.current) {
      confirmCallbackRef.current();
      confirmCallbackRef.current = null;
    }
  };

  const handleCancel = () => {
    setShowDialog(false);
    confirmCallbackRef.current = null;
  };

  const value = { isDirty, setIsDirty, showPrompt };

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <AlertDialog open={showDialog} onOpenChange={setShowDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to leave? Your changes will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancel}>Stay on Page</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm}>Leave Page</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </UnsavedChangesContext.Provider>
  );
}
