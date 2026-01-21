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
  logToEdit?: WorkLog;
  onUpdateLog?: (task: Task, workLog: WorkLog) => void;
}

export default function LogWorkDialog({ task, open, onOpenChange, onLogWork, logToEdit, onUpdateLog }: LogWorkDialogProps) {
  const isEditMode = !!logToEdit;
  const [workLogData, setWorkLogData] = useState({
    date: new Date().toISOString().split('T')[0],
    timeIn: '',
    timeOut: '',
    quantityDone: '',
  });
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      if (isEditMode && logToEdit) {
        setWorkLogData({
          date: logToEdit.date,
          timeIn: logToEdit.timeIn,
          timeOut: logToEdit.timeOut,
          quantityDone: logToEdit.quantityDone?.toString() || '',
        });
      } else {
        setWorkLogData({
          date: new Date().toISOString().split('T')[0],
          timeIn: '',
          timeOut: '',
          quantityDone: '',
        });
      }
    }
  }, [open, isEditMode, logToEdit]);

  const handleSubmit = () => {
    if (!task || !workLogData.date || !workLogData.timeIn || !workLogData.timeOut) {
      toast({
        variant: 'destructive',
        title: 'Missing Fields',
        description: 'Please fill out the date, time in, and time out.',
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

    const newQuantityForLog = workLogData.quantityDone ? parseInt(workLogData.quantityDone, 10) : 0;

    if (task.quantity != null) {
      const currentTotalQuantityDone = task.quantityDone || 0;

      if (isEditMode && logToEdit) {
        const oldQuantityForLog = logToEdit.quantityDone || 0;
        const newTotalQuantity = currentTotalQuantityDone - oldQuantityForLog + newQuantityForLog;

        if (newTotalQuantity > task.quantity) {
          toast({
            variant: 'destructive',
            title: 'Quantity Exceeded',
            description: `This update would exceed the total quantity. You can add up to ${task.quantity - (currentTotalQuantityDone - oldQuantityForLog)} more.`,
          });
          return;
        }
      } else { // New log
        const newTotalQuantity = currentTotalQuantityDone + newQuantityForLog;
        if (newTotalQuantity > task.quantity) {
          toast({
            variant: 'destructive',
            title: 'Quantity Exceeded',
            description: `Logging this amount would exceed the total quantity. You can log up to ${task.quantity - currentTotalQuantityDone} more.`,
          });
          return;
        }
      }
    }


    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;
    const quantityDone = workLogData.quantityDone ? parseInt(workLogData.quantityDone, 10) : undefined;

    if (isEditMode && onUpdateLog && logToEdit) {
      onUpdateLog(task, {
        ...logToEdit,
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours,
        quantityDone,
      });
    } else {
      const log: WorkLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours: hours,
        quantityDone: quantityDone,
      };
      onLogWork(task, log);
    }
    
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">{isEditMode ? 'Edit' : 'Log'} Work</DialogTitle>
          <DialogDescription>Log progress for: {task.name}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-6">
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
          {task.quantity != null && (
            <div className="grid gap-2">
              <Label htmlFor="quantity-done">Quantity Done</Label>
              <Input id="quantity-done" type="number" placeholder="e.g., 5" value={workLogData.quantityDone} onChange={e => setWorkLogData({...workLogData, quantityDone: e.target.value})} />
            </div>
          )}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleSubmit}>{isEditMode ? 'Update Log' : 'Log Work'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
