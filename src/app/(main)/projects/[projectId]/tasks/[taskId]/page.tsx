'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, WorkLog } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Edit } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import { Progress } from '@/components/ui/progress';
import EditTaskDialog from '@/components/tasks/edit-task-dialog';
import { useAuth } from '@/firebase';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function parseSafeArray(val: any): any[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function WorkHistory({ workLogs }: { workLogs?: WorkLog[] }) {
  const safeLogs = parseSafeArray(workLogs);

  return (
    <div className="rounded-lg border border-gray-100 overflow-hidden bg-white">
      <Table>
        <TableHeader>
          <TableRow className="bg-[#edf6f0] hover:bg-[#edf6f0] border-b border-gray-100">
            <TableHead className="text-[11px] font-semibold text-[#2e5b3e] h-7 py-1 px-3">Date</TableHead>
            <TableHead className="text-[11px] font-semibold text-[#2e5b3e] h-7 py-1 px-3">Hours</TableHead>
            <TableHead className="text-[11px] font-semibold text-[#2e5b3e] h-7 py-1 px-3">Users</TableHead>
            <TableHead className="text-[11px] font-semibold text-[#2e5b3e] h-7 py-1 px-3">Qty Done</TableHead>
            <TableHead className="text-[11px] font-semibold text-[#2e5b3e] h-7 py-1 px-3">Description</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {safeLogs.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-3 px-3">
                No work history entries logged for this task yet.
              </TableCell>
            </TableRow>
          ) : (
            [...safeLogs]
              .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
              .map(log => {
                const logUsers = parseSafeArray(log.users);
                const userNames = logUsers.map((u: any) => u?.displayName || u?.name || u?.email).filter(Boolean).join(', ');
                const logDate = log.date ? format(new Date(log.date), 'MMM dd, yyyy') : '-';
                return (
                  <TableRow key={log.id} className="border-b border-gray-100/80 hover:bg-gray-50/50">
                    <TableCell className="text-xs font-medium text-gray-900 py-1.5 px-3">{logDate}</TableCell>
                    <TableCell className="text-xs text-gray-700 py-1.5 px-3">{(Number(log.hours) || 0).toFixed(2)}</TableCell>
                    <TableCell className="text-xs text-gray-700 py-1.5 px-3">{userNames || '-'}</TableCell>
                    <TableCell className="text-xs text-gray-700 py-1.5 px-3">{log.quantityDone ?? '-'}</TableCell>
                    <TableCell className="text-xs text-gray-600 py-1.5 px-3">{log.description || '-'}</TableCell>
                  </TableRow>
                );
              })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export default function TaskPage() {
  const params = useParams<{ projectId: string; workScopeId: string; taskId: string }>();
  const { projectId, workScopeId, taskId } = params;
  const router = useRouter();
  
  const { projects, isLoading } = useProjects();
  const { profile } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);

  const [isEditTaskDialogOpen, setIsEditTaskDialogOpen] = useState(false);

  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        const currentWorkScope = currentProject.workScopes.find(ws => ws.id === workScopeId || ws.tasks.some(t => t.id === taskId));
        if (currentWorkScope) {
          setWorkScope(currentWorkScope);
          const currentTask = currentWorkScope.tasks.find(t => t.id === taskId);
          if (currentTask) {
            setTask(currentTask);
          }
        }
      }
    }
  }, [projects, projectId, workScopeId, taskId]);

  const isSystemManager = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
  const canEdit = isSystemManager;

  if (isLoading) {
    return (
      <div className="p-3 max-w-5xl mx-auto space-y-3">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    );
  }

  if (!project || !workScope || !task) {
    return <div className="p-6 text-center text-muted-foreground text-sm">Task not found.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto p-2.5 sm:p-4 space-y-3">
      {/* Back Link */}
      <div>
        <button
          onClick={() => router.back()}
          className="inline-flex items-center text-xs font-medium text-gray-500 hover:text-gray-900 transition-colors"
        >
          ← Back to {workScope.name}
        </button>
      </div>

      {/* Main Container */}
      <div className="bg-white border border-gray-100 rounded-xl p-3.5 sm:p-4 shadow-sm space-y-4">
        {/* Top Header Row */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-gray-900">{task.name}</h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">View the task details.</p>
          </div>
          {canEdit && (
            <Button
              onClick={() => setIsEditTaskDialogOpen(true)}
              className="bg-[#52ab76] hover:bg-[#439663] text-white font-medium text-xs px-3 h-7.5 gap-1.5 shadow-sm rounded-md"
            >
              <Edit className="h-3 w-3" />
              Edit Task
            </Button>
          )}
        </div>

        {/* Task Form Inputs */}
        <div className="grid gap-2.5">
          <div className="grid gap-1">
            <Label htmlFor="task-name" className="text-[11px] font-semibold text-gray-700">Task Name</Label>
            <Input
              id="task-name"
              value={task.name}
              disabled
              className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="grid gap-1">
              <Label htmlFor="status" className="text-[11px] font-semibold text-gray-700">Status</Label>
              <Input
                id="status"
                value={task.status}
                disabled
                className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="priority" className="text-[11px] font-semibold text-gray-700">Priority</Label>
              <Input
                id="priority"
                value={task.priority}
                disabled
                className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="grid gap-1">
              <Label htmlFor="start-date" className="text-[11px] font-semibold text-gray-700">Start Date</Label>
              <Input
                id="start-date"
                type="text"
                value={task.startDate ? format(new Date(task.startDate), 'MMM dd, yyyy') : 'Not started'}
                disabled
                className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="due-date" className="text-[11px] font-semibold text-gray-700">Due Date</Label>
              <Input
                id="due-date"
                type="text"
                value={task.dueDate || ''}
                disabled
                className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="grid gap-1">
              <Label htmlFor="minutes-per-qty" className="text-[11px] font-semibold text-gray-700">Minutes/Qty</Label>
              <Input
                id="minutes-per-qty"
                type="text"
                value={task.minutesPerQty ?? ''}
                disabled
                className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="quantity" className="text-[11px] font-semibold text-gray-700">Quantity</Label>
              <Input
                id="quantity"
                type="text"
                value={task.quantity ?? ''}
                placeholder="e.g. 1"
                disabled
                className="h-8 text-xs bg-white border-gray-200 text-gray-900 rounded-md px-2.5 disabled:opacity-100"
              />
            </div>
          </div>

          <div className="grid gap-1">
            <Label htmlFor="notes" className="text-[11px] font-semibold text-gray-700">Notes</Label>
            <Textarea
              id="notes"
              placeholder="Add any notes about this task..."
              value={task.notes || ''}
              disabled
              className="min-h-[55px] text-xs bg-white border-gray-200 text-gray-900 placeholder:text-gray-400 p-2.5 rounded-md disabled:opacity-100 resize-none"
            />
          </div>
        </div>

        {/* Progress Summary Section */}
        <div className="pt-1">
          <h3 className="text-xs sm:text-sm font-bold text-gray-900 mb-2">Progress Summary</h3>
          <div className="rounded-lg border border-gray-100 bg-[#fcfdfc] p-3 space-y-2">
            {task.quantity != null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-500">Quantity Done:</span>
                  <span className="font-bold text-gray-900">{task.quantityDone || 0} / {task.quantity}</span>
                </div>
                <Progress
                  value={task.quantity > 0 ? Math.min(100, ((task.quantityDone || 0) / task.quantity) * 100) : 0}
                  className="h-1.5 bg-gray-200 [&>div]:bg-[#52ab76] rounded-full"
                />
              </div>
            )}
            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="font-medium text-gray-500">Hours Logged:</span>
              <span className="font-bold text-gray-900">{task.loggedHours?.toFixed(2) || '0.00'} hrs</span>
            </div>
          </div>
        </div>

        {/* Work History Section */}
        <div className="pt-1">
          <h3 className="text-xs sm:text-sm font-bold text-gray-900 mb-2">Work History</h3>
          <WorkHistory workLogs={task.workLogs} />
        </div>
      </div>

      <EditTaskDialog
        open={isEditTaskDialogOpen}
        onOpenChange={setIsEditTaskDialogOpen}
        project={project}
        workScope={workScope}
        task={task}
      />
    </div>
  );
}
