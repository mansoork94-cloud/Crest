'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Task, WorkLog } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { useAuth } from '@/firebase/auth/auth-provider';

interface LogWorkDialogProps {
  task?: Task | null;
  tasks?: Task[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogWork: (task: Task, workLog: Omit<WorkLog, 'id'>) => void;
  logToEdit?: WorkLog;
  onUpdateLog?: (task: Task, workLog: WorkLog) => void;
}

export default function LogWorkDialog({ task: taskProp, tasks = [], open, onOpenChange, onLogWork, logToEdit, onUpdateLog }: LogWorkDialogProps) {
  const { user, profile } = useAuth();
  const isEditMode = !!logToEdit;
  const isSingleTaskMode = !!taskProp && !isEditMode;
  
  const { toast } = useToast();

  const [selectedTaskId, setSelectedTaskId] = useState<string | undefined>(undefined);
  const [workLogData, setWorkLogData] = useState({
    date: new Date().toISOString().split('T')[0],
    timeIn: '',
    timeOut: '',
    quantityDone: '',
  });

  const activeTask = isEditMode || isSingleTaskMode ? taskProp : tasks.find(t => t.id === selectedTaskId);

  const resetForm = () => {
    setWorkLogData({
      date: new Date().toISOString().split('T')[0],
      timeIn: '',
      timeOut: '',
      quantityDone: '',
    });
    setSelectedTaskId(undefined);
  };

  useEffect(() => {
    if (open) {
      if (isEditMode && logToEdit) {
        setSelectedTaskId(taskProp?.id);
        setWorkLogData({
          date: logToEdit.date,
          timeIn: logToEdit.timeIn,
          timeOut: logToEdit.timeOut,
          quantityDone: logToEdit.quantityDone?.toString() || '',
        });
      } else if (isSingleTaskMode) {
        setSelectedTaskId(taskProp?.id);
        setWorkLogData({
          date: new Date().toISOString().split('T')[0],
          timeIn: '',
          timeOut: '',
          quantityDone: '',
        });
      } else {
        resetForm();
      }
    }
  }, [open, isEditMode, logToEdit, taskProp, isSingleTaskMode]);

  const handleSubmit = () => {
    if (!activeTask) {
      toast({
        variant: 'destructive',
        title: 'No Task Selected',
        description: 'Please select a task to log work for.',
      });
      return;
    }
    
    if (!user || !profile) {
      toast({
        variant: 'destructive',
        title: 'Not Authenticated',
        description: 'You must be logged in to log work.',
      });
      return;
    }

    if (!workLogData.date || !workLogData.timeIn || !workLogData.timeOut) {
      toast({
        variant: 'destructive',
        title: 'Missing Fields',
        description: 'Please fill out all fields.',
      });
      return;
    }
    
    const timeInDate = new Date(`${workLogData.date}T${workLogData.timeIn}`);
    const timeOutDate = new Date(`${workLogData.date}T${workLogData.timeOut}`);

    if (timeOutDate <= timeInDate) {
      toast({
        variant: 'destructive',
        title: 'Invalid Time',
        description: 'Time out must be after time in.',
      });
      return;
    }

    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;
    const quantityDone = workLogData.quantityDone ? parseInt(workLogData.quantityDone, 10) : undefined;
    
    const workLogUsers = [{ uid: user.uid, displayName: profile.displayName || profile.email! }];

    if (isEditMode && onUpdateLog && logToEdit) {
      onUpdateLog(activeTask, {
        id: logToEdit.id,
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours,
        quantityDone,
        users: workLogUsers,
      });
    } else {
        const newLog: Omit<WorkLog, 'id'> = {
            date: workLogData.date,
            timeIn: workLogData.timeIn,
            timeOut: workLogData.timeOut,
            hours,
            quantityDone,
            users: workLogUsers,
        };
        onLogWork(activeTask, newLog);
    }
    
    onOpenChange(false);
  };

  const isFormDisabled = !activeTask && !isEditMode && !isSingleTaskMode;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">{isEditMode ? 'Edit' : 'Log'} Work</DialogTitle>
          <DialogDescription>
            {isEditMode ? `Editing log for: ${activeTask?.name}` : isSingleTaskMode ? `Logging work for: ${activeTask?.name}` : 'Select a task to log work against.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-6">
          {!isEditMode && !isSingleTaskMode && (
             <div className="grid gap-2">
                <Label htmlFor="task-select">Task</Label>
                <Select value={selectedTaskId} onValueChange={setSelectedTaskId}>
                    <SelectTrigger id="task-select" className="w-full">
                        <SelectValue placeholder="Select a task" />
                    </SelectTrigger>
                    <SelectContent>
                        {tasks.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
          )}
          <fieldset disabled={isFormDisabled} className="grid gap-6 disabled:opacity-50">
            <div className="grid gap-2">
                <Label htmlFor="log-date">Date</Label>
                <Input id="log-date" type="date" value={workLogData.date} onChange={e => setWorkLogData({...workLogData, date: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                <Label htmlFor="time-in">Time In</Label>
                <Input id="time-in" type="time" value={workLogData.timeIn} onChange={e => setWorkLogData({...workLogData, timeIn: e.target.value})} />
                </div>
                <div className="grid gap-2">
                <Label htmlFor="time-out">Time Out</Label>
                <Input id="time-out" type="time" value={workLogData.timeOut} onChange={e => setWorkLogData({...workLogData, timeOut: e.target.value})} />
                </div>
            </div>
            {activeTask?.quantity != null && (
                <div className="grid gap-2">
                <Label htmlFor="quantity-done">Quantity Done</Label>
                <Input id="quantity-done" type="number" placeholder="e.g., 5" value={workLogData.quantityDone} onChange={e => setWorkLogData({...workLogData, quantityDone: e.target.value})} />
                </div>
            )}
          </fieldset>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleSubmit} disabled={isFormDisabled}>{isEditMode ? 'Update Log' : 'Log Work'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
