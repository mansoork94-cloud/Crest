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
import type { Task, WorkLog, Employee } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { ChevronDown } from 'lucide-react';

interface LogWorkDialogProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogWork: (task: Task, workLogs: Omit<WorkLog, 'id'>[]) => void;
  logToEdit?: WorkLog;
  onUpdateLog?: (task: Task, workLog: WorkLog) => void;
}

export default function LogWorkDialog({ task, open, onOpenChange, onLogWork, logToEdit, onUpdateLog }: LogWorkDialogProps) {
  const isEditMode = !!logToEdit;
  const { toast } = useToast();
  const firestore = useFirestore();

  const [workLogData, setWorkLogData] = useState({
    date: new Date().toISOString().split('T')[0],
    timeIn: '',
    timeOut: '',
    quantityDone: '',
  });
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);

  const employeesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'employees');
  }, [firestore]);
  const { data: employees, isLoading: isLoadingEmployees } = useCollection<Employee>(employeesCollection);

  useEffect(() => {
    if (open) {
      if (isEditMode && logToEdit) {
        setWorkLogData({
          date: logToEdit.date,
          timeIn: logToEdit.timeIn,
          timeOut: logToEdit.timeOut,
          quantityDone: logToEdit.quantityDone?.toString() || '',
        });
        setEmployeeIds(logToEdit.employeeId ? [logToEdit.employeeId] : []);
      } else {
        setWorkLogData({
          date: new Date().toISOString().split('T')[0],
          timeIn: '',
          timeOut: '',
          quantityDone: '',
        });
        setEmployeeIds([]);
      }
    }
  }, [open, isEditMode, logToEdit]);

  const handleSubmit = () => {
    if (!task || !workLogData.date || !workLogData.timeIn || !workLogData.timeOut || employeeIds.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Missing Fields',
        description: 'Please fill out all fields, including selecting at least one employee.',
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

    if (isEditMode && onUpdateLog && logToEdit) {
       const selectedEmployee = employees?.find(e => e.id === employeeIds[0]);
        if (!selectedEmployee) {
            toast({ variant: 'destructive', title: 'Employee not found' });
            return;
        }
      onUpdateLog(task, {
        ...logToEdit,
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours,
        quantityDone,
        employeeId: selectedEmployee.id,
        employeeName: selectedEmployee.name,
      });
    } else {
        const newLogs: Omit<WorkLog, 'id'>[] = [];
        employeeIds.forEach(id => {
            const selectedEmployee = employees?.find(e => e.id === id);
            if (selectedEmployee) {
                const log: Omit<WorkLog, 'id'> = {
                    date: workLogData.date,
                    timeIn: workLogData.timeIn,
                    timeOut: workLogData.timeOut,
                    hours: hours,
                    quantityDone: quantityDone,
                    employeeId: selectedEmployee.id,
                    employeeName: selectedEmployee.name,
                };
                newLogs.push(log);
            }
        });
        if (newLogs.length > 0) {
            onLogWork(task, newLogs);
        }
    }
    
    onOpenChange(false);
  };

  if (!task) return null;

  const selectedEmployeesText =
    employeeIds.length === 0
        ? 'Select employees'
        : employeeIds.length === 1
        ? employees?.find(e => e.id === employeeIds[0])?.name ?? '1 employee selected'
        : `${employeeIds.length} employees selected`;


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">{isEditMode ? 'Edit' : 'Log'} Work</DialogTitle>
          <DialogDescription>Log progress for: {task.name}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-6">
          <div className="grid gap-2">
            <Label htmlFor="employee">Employee</Label>
            {isEditMode ? (
              <Select value={employeeIds[0] || ''} onValueChange={(id) => setEmployeeIds(id ? [id] : [])}>
                  <SelectTrigger id="employee">
                      <SelectValue placeholder="Select an employee" />
                  </SelectTrigger>
                  <SelectContent>
                      {isLoadingEmployees ? (
                          <SelectItem value="loading" disabled>Loading...</SelectItem>
                      ) : (
                          employees?.map(emp => (
                              <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                          ))
                      )}
                  </SelectContent>
              </Select>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full justify-between">
                        <span>{selectedEmployeesText}</span>
                        <ChevronDown className="h-4 w-4 opacity-50" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-[--radix-dropdown-menu-trigger-width]">
                    {isLoadingEmployees ? (
                        <DropdownMenuItem disabled>Loading...</DropdownMenuItem>
                    ) : (
                        employees?.map(emp => (
                            <DropdownMenuCheckboxItem
                                key={emp.id}
                                checked={employeeIds.includes(emp.id)}
                                onCheckedChange={(checked) => {
                                    setEmployeeIds(currentIds => 
                                        checked 
                                        ? [...currentIds, emp.id]
                                        : currentIds.filter(id => id !== emp.id)
                                    )
                                }}
                            >
                                {emp.name}
                            </DropdownMenuCheckboxItem>
                        ))
                    )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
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
              <Label htmlFor="quantity-done">Quantity Done (per employee)</Label>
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
