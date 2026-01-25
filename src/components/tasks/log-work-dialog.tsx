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
import type { Task, WorkLog, Employee, WorkLogEmployee } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { ChevronDown } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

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
  const isEditMode = !!logToEdit;
  const isSingleTaskMode = !!taskProp && !isEditMode;
  
  const { toast } = useToast();
  const firestore = useFirestore();

  const [selectedTaskId, setSelectedTaskId] = useState<string | undefined>(undefined);
  const [workLogData, setWorkLogData] = useState({
    date: new Date().toISOString().split('T')[0],
    timeIn: '',
    timeOut: '',
    quantityDone: '',
  });
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);

  const activeTask = isEditMode || isSingleTaskMode ? taskProp : tasks.find(t => t.id === selectedTaskId);

  const employeesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'employees');
  }, [firestore]);
  const { data: employees, isLoading: isLoadingEmployees } = useCollection<Employee>(employeesCollection);

  const resetForm = () => {
    setWorkLogData({
      date: new Date().toISOString().split('T')[0],
      timeIn: '',
      timeOut: '',
      quantityDone: '',
    });
    setSelectedEmployeeIds([]);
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
        setSelectedEmployeeIds(logToEdit.employees?.map(e => e.id) || []);
      } else if (isSingleTaskMode) {
        setSelectedTaskId(taskProp?.id);
        setWorkLogData({
          date: new Date().toISOString().split('T')[0],
          timeIn: '',
          timeOut: '',
          quantityDone: '',
        });
        setSelectedEmployeeIds([]);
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

    if (!workLogData.date || !workLogData.timeIn || !workLogData.timeOut || selectedEmployeeIds.length === 0) {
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
    
    const selectedEmployees = employees?.filter(u => selectedEmployeeIds.includes(u.id)) || [];
    if (selectedEmployees.length === 0) {
        toast({ variant: 'destructive', title: 'No employees selected' });
        return;
    }
    const employeeLogData: WorkLogEmployee[] = selectedEmployees.map(e => ({
        id: e.id,
        name: e.name,
    }));

    if (isEditMode && onUpdateLog && logToEdit) {
      onUpdateLog(activeTask, {
        id: logToEdit.id,
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours,
        quantityDone,
        employees: employeeLogData,
      });
    } else {
        const newLog: Omit<WorkLog, 'id'> = {
            date: workLogData.date,
            timeIn: workLogData.timeIn,
            timeOut: workLogData.timeOut,
            hours,
            quantityDone,
            employees: employeeLogData,
        };
        onLogWork(activeTask, newLog);
    }
    
    onOpenChange(false);
  };

  const selectedEmployeesText =
    selectedEmployeeIds.length === 0
        ? 'Select employees'
        : selectedEmployeeIds.length === 1
        ? employees?.find(u => u.id === selectedEmployeeIds[0])?.name ?? '1 employee selected'
        : `${selectedEmployeeIds.length} employees selected`;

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
                <Label htmlFor="employee">Employee(s)</Label>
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
                            employees?.map(employee => (
                                <DropdownMenuCheckboxItem
                                    key={employee.id}
                                    checked={selectedEmployeeIds.includes(employee.id)}
                                    onCheckedChange={(checked) => {
                                        setSelectedEmployeeIds(currentIds => 
                                            checked 
                                            ? [...currentIds, employee.id]
                                            : currentIds.filter(id => id !== employee.id)
                                        )
                                    }}
                                >
                                    {employee.name}
                                </DropdownMenuCheckboxItem>
                            ))
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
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
