'use client';

import type { Project } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { CheckCircle2, AlertTriangle, Package, Clock } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function ProjectStats({ project }: { project: Project }) {
  const allTasks = useMemo(() => {
    const rawScopes = project.allowMultipleSites 
        ? (project.projectSites || []).flatMap(s => getSafeWorkScopes(s?.workScopes))
        : getSafeWorkScopes(project.workScopes);
    return rawScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
  }, [project.workScopes, project.projectSites, project.allowMultipleSites]);
  
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t?.status === 'Done').length;
  
  const completionPercentage = useMemo(() => {
    if (!project.allowMultipleSites) {
        if (totalTasks === 0) return 0;
        const totalQty = allTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
        if (totalQty > 0) return (allTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0) / totalQty) * 100;
        return allTasks.every(t => t?.status === 'Done') ? 100 : 0;
    } else {
        const sites = project.projectSites || [];
        if (sites.length === 0) return 0;
        const siteProgresses = sites.map(s => {
            const siteScopes = getSafeWorkScopes(s?.workScopes);
            const tasks = siteScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
            const totalQty = tasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
            if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0) / totalQty) * 100;
            return tasks.length > 0 && tasks.every(t => t?.status === 'Done') ? 100 : 0;
        });
        return siteProgresses.reduce((acc, p) => acc + p, 0) / siteProgresses.length;
    }
  }, [project.allowMultipleSites, project.projectSites, allTasks, totalTasks]);

  const displayCompletionPercentage = useMemo(() => {
    if (completionPercentage >= 100) return 100;
    return Math.min(99, Math.floor(completionPercentage));
  }, [completionPercentage]);

  const [overdueTasks, setOverdueTasks] = useState(0);

  useEffect(() => {
    const calculateOverdue = () => {
      setOverdueTasks(allTasks.filter(t => t?.dueDate && new Date(t.dueDate) < new Date() && t?.status !== 'Done').length);
    };
    calculateOverdue();
    const interval = setInterval(calculateOverdue, 60000);
    return () => clearInterval(interval);
  }, [allTasks]);

  const totalQuantity = allTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
  const totalQuantityDone = allTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
  const quantityPercentage = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : 0;
  
  const totalHoursRequired = useMemo(() => {
    return allTasks.reduce((acc, task) => {
      if (task?.minutesPerQty && task?.quantity) {
        return acc + (task.minutesPerQty * task.quantity) / 60;
      }
      return acc;
    }, 0);
  }, [allTasks]);

  const totalHoursTracked = useMemo(() => {
      if (project.allowMultipleSites) {
          return (project.projectSites || []).reduce((acc, site) => {
              return acc + (site.groupWorkLogs || []).reduce((logAcc, log) => logAcc + log.hours, 0);
          }, 0);
      }
      return (project.groupWorkLogs || []).reduce((acc, log) => acc + log.hours, 0);
  }, [project.groupWorkLogs, project.projectSites, project.allowMultipleSites]);

  return (
    <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
      {/* Overall Progress */}
      <Card className="rounded-xl border border-border/80 shadow-xs hover:border-primary/40 transition-colors p-2.5 px-3 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">Overall Progress</span>
          <div className="p-1 rounded-md bg-primary/10 text-primary shrink-0">
            <CheckCircle2 className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-lg font-bold font-headline leading-none">{displayCompletionPercentage}%</div>
          <span className="text-[9px] text-muted-foreground truncate">site completion</span>
        </div>
        <Progress value={displayCompletionPercentage} className="mt-1.5 h-1 rounded-full" />
      </Card>

      {/* Quantity Progress */}
      <Card className="rounded-xl border border-border/80 shadow-xs hover:border-indigo-500/40 transition-colors p-2.5 px-3 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">Quantity Progress</span>
          <div className="p-1 rounded-md bg-indigo-500/10 text-indigo-500 shrink-0">
            <Package className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-lg font-bold font-headline leading-none">{totalQuantityDone} / {totalQuantity}</div>
          <span className="text-[9px] text-muted-foreground truncate">qty completed</span>
        </div>
        <Progress value={quantityPercentage} className="mt-1.5 h-1 rounded-full" />
      </Card>

      {/* Overdue Tasks */}
      <Card className={overdueTasks > 0 
        ? 'rounded-xl border-red-500/50 bg-red-500/5 shadow-xs p-2.5 px-3 flex flex-col justify-between' 
        : 'rounded-xl border border-border/80 shadow-xs hover:border-amber-500/40 transition-colors p-2.5 px-3 flex flex-col justify-between'
      }>
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">Overdue Tasks</span>
          <div className="p-1 rounded-md bg-amber-500/10 text-amber-500 shrink-0">
            <AlertTriangle className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className={overdueTasks > 0 ? "text-lg font-bold font-headline leading-none text-red-500" : "text-lg font-bold font-headline leading-none"}>
            {overdueTasks}
          </div>
          <span className="text-[9px] text-muted-foreground truncate">past due date</span>
        </div>
      </Card>

      {/* Hours Required */}
      <Card className="rounded-xl border border-border/80 shadow-xs hover:border-cyan-500/40 transition-colors p-2.5 px-3 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">Hours Required</span>
          <div className="p-1 rounded-md bg-cyan-500/10 text-cyan-500 shrink-0">
            <Clock className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-lg font-bold font-headline leading-none">{totalHoursRequired.toFixed(2)}</div>
          <span className="text-[9px] text-muted-foreground truncate">estimated total</span>
        </div>
      </Card>

      {/* Hours Tracked */}
      <Card className="rounded-xl border border-border/80 shadow-xs hover:border-emerald-500/40 transition-colors p-2.5 px-3 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">Hours Tracked</span>
          <div className="p-1 rounded-md bg-emerald-500/10 text-emerald-500 shrink-0">
            <Clock className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-lg font-bold font-headline leading-none text-emerald-600 dark:text-emerald-400">{totalHoursTracked.toFixed(2)}</div>
          <span className="text-[9px] text-muted-foreground truncate">from daily logs</span>
        </div>
      </Card>
    </div>
  );
}
