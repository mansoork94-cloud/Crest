'use client';

import { useState, useMemo } from 'react';
import type { Project, Task } from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Activity } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';

interface DailyProgressDialogProps {
  project: Project;
}

type DailyProgress = {
  task: Task;
  hoursToday: number;
  quantityDoneToday: number;
};

export default function DailyProgressDialog({ project }: DailyProgressDialogProps) {
  const [open, setOpen] = useState(false);

  const dailyProgress: DailyProgress[] = useMemo(() => {
    if (!project) return [];
    
    const todayStr = format(new Date(), 'yyyy-MM-dd');

    const progress: DailyProgress[] = [];

    const allTasks = project.workScopes?.flatMap(ws => ws.tasks) || [];

    allTasks.forEach(task => {
      const workLogsToday = task.workLogs?.filter(log => log.date === todayStr) || [];

      if (workLogsToday.length > 0) {
        const hoursToday = workLogsToday.reduce((acc, log) => acc + log.hours, 0);
        const quantityDoneToday = workLogsToday.reduce((acc, log) => acc + (log.quantityDone || 0), 0);
        progress.push({
          task,
          hoursToday,
          quantityDoneToday,
        });
      }
    });

    return progress;
  }, [project]);

  const totalHoursToday = useMemo(() => {
    return dailyProgress.reduce((acc, item) => acc + item.hoursToday, 0);
  }, [dailyProgress]);
  
  const totalTasksWorkedOn = dailyProgress.length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Activity className="mr-2 h-4 w-4" />
          Daily Task Progress
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Daily Task Progress</DialogTitle>
        </DialogHeader>
        <div className="py-6">
          {dailyProgress.length > 0 ? (
            <>
              <p className="mb-4 text-muted-foreground">
                Here's a summary of the progress made today on the "{project.name}" project.
              </p>
              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Task</TableHead>
                      <TableHead className="text-right">Hours Logged</TableHead>
                      <TableHead className="text-right">Quantity Done</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dailyProgress.map(({ task, hoursToday, quantityDoneToday }) => (
                      <TableRow key={task.id}>
                        <TableCell className="font-medium">{task.name}</TableCell>
                        <TableCell className="text-right">{hoursToday.toFixed(2)}</TableCell>
                        <TableCell className="text-right">{task.quantity ? (quantityDoneToday > 0 ? quantityDoneToday : '-') : '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex justify-end gap-6 border-t pt-4">
                  <div className="text-right">
                      <p className="text-sm text-muted-foreground">Tasks Worked On</p>
                      <p className="text-lg font-bold">{totalTasksWorkedOn}</p>
                  </div>
                  <div className="text-right">
                      <p className="text-sm text-muted-foreground">Total Hours</p>
                      <p className="text-lg font-bold">{totalHoursToday.toFixed(2)}</p>
                  </div>
              </div>
            </>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No progress has been logged for today.
            </p>
          )}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
