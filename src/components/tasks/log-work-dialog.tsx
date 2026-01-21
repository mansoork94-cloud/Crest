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

interface LogWorkDialogProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogWork: (task: Task, workLog: WorkLog) => void;
}

export default function LogWorkDialog({ task, open, onOpenChange, onLogWork }: LogWorkDialogProps) {
  const [newWorkLog, setNewWorkLog] = useState({
    date: new Date().toISOString().split('T')[0],
    timeIn: '',
    timeOut: '',
    quantityDone: '',
  });
  const { toast } = useToast();

  useEffect(() => {
    // Reset form when dialog is closed or task changes
    if (!open) {
      setNewWorkLog({
        date: new Date().toISOString().split('T')[0],
        timeIn: '',
        timeOut: '',
        quantityDone: '',
      });
    }
  }, [open]);

  const handleLogWork = () => {
    if (!task || !newWorkLog.date || !newWorkLog.timeIn || !newWorkLog.timeOut) {
      toast({
        variant: 'destructive',
        title: 'Missing Fields',
        description: 'Please fill out the date, time in, and time out.',
      });
      return;
    }

    const timeInDate = new Date(`${newWorkLog.date}T${newWorkLog.timeIn}`);
    const timeOutDate = new Date(`${newWorkLog.date}T${newWorkLog.timeOut}`);

    if (timeOutDate <= timeInDate) {
      toast({
        variant: 'destructive',
        title: 'Invalid Time',
        description: 'Time out must be after time in.',
      });
      return;
    }

    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;

    const log: WorkLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      date: newWorkLog.date,
      timeIn: newWorkLog.timeIn,
      timeOut: newWorkLog.timeOut,
      hours: hours,
      quantityDone: newWorkLog.quantityDone ? parseInt(newWorkLog.quantityDone, 10) : undefined,
    };

    onLogWork(task, log);
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Log Work</DialogTitle>
          <DialogDescription>Log progress for: {task.name}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-6">
          <div className="grid gap-2">
            <Label htmlFor="log-date">Date</Label>
            <Input id="log-date" type="date" value={newWorkLog.date} onChange={e => setNewWorkLog({...newWorkLog, date: e.target.value})} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="time-in">Time In</Label>
              <Input id="time-in" type="time" value={newWorkLog.timeIn} onChange={e => setNewWorkLog({...newWorkLog, timeIn: e.target.value})} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="time-out">Time Out</Label>
              <Input id="time-out" type="time" value={newWorkLog.timeOut} onChange={e => setNewWorkLog({...newWorkLog, timeOut: e.target.value})} />
            </div>
          </div>
          {task.quantity != null && (
            <div className="grid gap-2">
              <Label htmlFor="quantity-done">Quantity Done</Label>
              <Input id="quantity-done" type="number" placeholder="e.g., 5" value={newWorkLog.quantityDone} onChange={e => setNewWorkLog({...newWorkLog, quantityDone: e.target.value})} />
            </div>
          )}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleLogWork}>Log Work</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
