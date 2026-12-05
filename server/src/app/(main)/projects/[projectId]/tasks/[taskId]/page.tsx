'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, WorkLog } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, CheckSquare, Clock, Edit, Flag, Activity, History, ListChecks } from 'lucide-react';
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
    <div className="rounded-xl border border-gray-100 overflow-hidden bg-white">
      <Table>
        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
          <TableRow className="hover:bg-transparent border-none">
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 py-2.5 px-3">Date</TableHead>
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 py-2.5 px-3">Hours</TableHead>
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 py-2.5 px-3">Users</TableHead>
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 py-2.5 px-3">Qty Done</TableHead>
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 py-2.5 px-3">Description</TableHead>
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
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!project || !workScope || !task) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Task Not Found"
          subtitle="The requested task could not be located."
          icon={<CheckSquare className="h-5 w-5" />}
          actions={
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-center text-muted-foreground text-sm">Task not found.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={task.name}
        subtitle={`${project.name} • ${workScope.name}`}
        badge={task.status}
        icon={<CheckSquare className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {workScope.name}
            </Button>
            {canEdit && (
              <Button
                type="button"
                onClick={() => setIsEditTaskDialogOpen(true)}
                className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
              >
                <Edit className="h-3.5 w-3.5" />
                Edit Task
              </Button>
            )}
          </>
        }
      />

      <MatrixKpiGrid>
        <MatrixKpiCard
          label="Status"
          value={task.status}
          valueClassName="text-[#2e5b3e]"
          icon={<Activity className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Priority"
          value={task.priority}
          iconBgClassName="bg-amber-50 text-amber-600"
          valueClassName="text-amber-700"
          icon={<Flag className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Quantity Done"
          value={task.quantity != null ? `${task.quantityDone || 0} / ${task.quantity}` : `${task.quantityDone || 0}`}
          iconBgClassName="bg-emerald-50 text-[#52ab76]"
          icon={<ListChecks className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Hours Logged"
          value={`${task.loggedHours?.toFixed(2) || '0.00'} hrs`}
          iconBgClassName="bg-indigo-50 text-indigo-600"
          valueClassName="text-indigo-700"
          icon={<Clock className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckSquare className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Task Details</CardTitle>
              <CardDescription className="text-xs text-gray-500">Specifications, schedule targets, and completion metrics.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Task Form Inputs */}
        <div className="grid gap-3">
          <div className="grid gap-1">
            <Label htmlFor="task-name" className="text-[11px] font-semibold text-gray-700">Task Name</Label>
            <Input
              id="task-name"
              value={task.name}
              disabled
              className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="status" className="text-[11px] font-semibold text-gray-700">Status</Label>
              <Input
                id="status"
                value={task.status}
                disabled
                className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="priority" className="text-[11px] font-semibold text-gray-700">Priority</Label>
              <Input
                id="priority"
                value={task.priority}
                disabled
                className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="start-date" className="text-[11px] font-semibold text-gray-700">Start Date</Label>
              <Input
                id="start-date"
                type="text"
                value={task.startDate ? format(new Date(task.startDate), 'MMM dd, yyyy') : 'Not started'}
                disabled
                className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="due-date" className="text-[11px] font-semibold text-gray-700">Due Date</Label>
              <Input
                id="due-date"
                type="text"
                value={task.dueDate || ''}
                disabled
                className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="minutes-per-qty" className="text-[11px] font-semibold text-gray-700">Minutes/Qty</Label>
              <Input
                id="minutes-per-qty"
                type="text"
                value={task.minutesPerQty ?? ''}
                disabled
                className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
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
                className="h-9 text-xs bg-white border-gray-200 text-gray-900 rounded-lg px-2.5 disabled:opacity-100"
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
              className="min-h-[60px] text-xs bg-white border-gray-200 text-gray-900 placeholder:text-gray-400 p-2.5 rounded-lg disabled:opacity-100 resize-none"
            />
          </div>
        </div>

        {/* Progress Summary Section */}
        <div className="pt-1">
          <h3 className="text-xs sm:text-sm font-bold text-gray-900 mb-2">Progress Summary</h3>
          <div className="rounded-xl border border-gray-100 bg-[#fafcfb] p-3.5 space-y-2">
            {task.quantity != null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-500">Quantity Done:</span>
                  <span className="font-bold text-gray-900">{task.quantityDone || 0} / {task.quantity}</span>
                </div>
                <Progress
                  value={task.quantity > 0 ? Math.min(100, ((task.quantityDone || 0) / task.quantity) * 100) : 0}
                  className="h-2 bg-gray-200 [&>div]:bg-[#52ab76] rounded-full"
                />
              </div>
            )}
            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="font-medium text-gray-500">Hours Logged:</span>
              <span className="font-bold text-gray-900">{task.loggedHours?.toFixed(2) || '0.00'} hrs</span>
            </div>
          </div>
        </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <History className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Work History</CardTitle>
              <CardDescription className="text-xs text-gray-500">Logged sessions and completed output for this task.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <WorkHistory workLogs={task.workLogs} />
        </CardContent>
      </Card>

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
