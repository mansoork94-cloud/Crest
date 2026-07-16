
'use client';

import type { Project } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { CheckCircle2, AlertTriangle, Package, Clock } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';

export default function ProjectStats({ project }: { project: Project }) {
  const allTasks = useMemo(() => {
    const scopes = project.allowMultipleSites 
        ? (project.projectSites || []).flatMap(s => s.workScopes || [])
        : project.workScopes || [];
    return scopes.flatMap(ws => ws.tasks || []);
  }, [project.workScopes, project.projectSites, project.allowMultipleSites]);
  
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.status === 'Done').length;
  
  const completionPercentage = useMemo(() => {
    if (!project.allowMultipleSites) {
        if (totalTasks === 0) return 0;
        const totalQty = allTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
        if (totalQty > 0) return (allTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
        return allTasks.every(t => t.status === 'Done') ? 100 : 0;
    } else {
        const sites = project.projectSites || [];
        if (sites.length === 0) return 0;
        const siteProgresses = sites.map(s => {
            const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
            const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
            if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
            return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
        });
        return siteProgresses.reduce((acc, p) => acc + p, 0) / siteProgresses.length;
    }
  }, [project.allowMultipleSites, project.projectSites, allTasks, totalTasks]);

  const [overdueTasks, setOverdueTasks] = useState(0);

  useEffect(() => {
    const calculateOverdue = () => {
      setOverdueTasks(allTasks.filter(t => new Date(t.dueDate) < new Date() && t.status !== 'Done').length);
    };
    calculateOverdue();
    const interval = setInterval(calculateOverdue, 60000); // update every minute
    return () => clearInterval(interval);
  }, [allTasks]);

  const totalQuantity = allTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
  const totalQuantityDone = allTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
  const quantityPercentage = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : 0;
  
  const totalHoursRequired = useMemo(() => {
    return allTasks.reduce((acc, task) => {
      if (task.minutesPerQty && task.quantity) {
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
    <div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overall Progress</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completionPercentage.toFixed(0)}%</div>
            <p className="text-xs text-muted-foreground">based on site completion</p>
            <Progress value={completionPercentage} className="mt-2 h-2" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Quantity Progress</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalQuantityDone} / {totalQuantity}</div>
            <p className="text-xs text-muted-foreground">total quantity completed</p>
            <Progress value={quantityPercentage} className="mt-2 h-2" />
          </CardContent>
        </Card>
        <Card className={overdueTasks > 0 ? 'border-destructive/50 text-destructive' : ''}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overdue Tasks</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overdueTasks}</div>
            <p className="text-xs text-muted-foreground">tasks past their due date</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Hours Required</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalHoursRequired.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">estimated total</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Hours Tracked</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalHoursTracked.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">from daily logs</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
