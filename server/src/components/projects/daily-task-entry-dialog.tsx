'use client';

import React from 'react';
import type { Project, GroupWorkLog } from '@/lib/types';
import GroupTaskForm from '@/components/projects/group-task-form';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ClipboardList, X } from 'lucide-react';

interface DailyTaskEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project | null;
  title?: string;
  subtitle?: string;
  groupWorkLog?: GroupWorkLog;
  onSave?: (updatedProject: Project) => Promise<void>;
}

export function DailyTaskEntryDialog({
  open,
  onOpenChange,
  project,
  title = 'Daily Task Entry',
  subtitle,
  groupWorkLog,
  onSave,
}: DailyTaskEntryDialogProps) {
  if (!project) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden">
        {/* Forest-Green Gradient Header */}
        <div className="bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
              <ClipboardList className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
              <DialogTitle className="text-base font-bold text-white leading-tight truncate">
                {groupWorkLog ? 'Edit Daily Task Entry' : title}
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/90 leading-tight truncate">
                {subtitle || project.name}
              </DialogDescription>
            </DialogHeader>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable White Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 bg-white">
          <GroupTaskForm
            project={project}
            groupWorkLog={groupWorkLog}
            isEmbedded
            onCancel={() => onOpenChange(false)}
            onSave={async (updatedProject) => {
              if (onSave) {
                await onSave(updatedProject);
              }
              onOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
