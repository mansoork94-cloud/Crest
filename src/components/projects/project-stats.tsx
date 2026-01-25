'use client';

import type { Project } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { CheckCircle2, AlertTriangle, Hourglass, Package } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';

export default function ProjectStats({ project }: { project: Project }) {
  const allTasks = useMemo(() => project.workScopes?.flatMap(ws => ws.tasks) || [], [project.workScopes]);
  
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.status === 'Done').length;
  const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  const [overdueTasks, setOverdueTasks] = useState(0);

  useEffect(() => {
    const calculateOverdue = () => {
      setOverdueTasks(allTasks.filter(t => new Date(t.dueDate) < new Date() && t.status !== 'Done').length);
    };
    calculateOverdue();
    const interval = setInterval(calculateOverdue, 60000); // update every minute
    return () => clearInterval(interval);
  }, [allTasks]);

  const totalLoggedHours = allTasks.reduce((acc, t) => acc + t.loggedHours, 0);
  const totalEstimatedHours = allTasks.reduce((acc, t) => acc + ((t.hoursPerQty || 0) * (t.quantity || 0)), 0);
  const hoursPercentage = totalEstimatedHours > 0 ? (totalLoggedHours / totalEstimatedHours) * 100 : 0;

  const totalQuantity = allTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
  const totalQuantityDone = allTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
  const quantityPercentage = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : 0;


  const chartData = allTasks.map(task => ({
    name: task.name.length > 15 ? `${task.name.substring(0, 15)}...` : task.name,
    Logged: task.loggedHours,
    Estimated: (task.hoursPerQty || 0) * (task.quantity || 0),
  }));

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Task Completion</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completedTasks} / {totalTasks}</div>
            <p className="text-xs text-muted-foreground">tasks completed</p>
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
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Hours Tracked</CardTitle>
            <Hourglass className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalLoggedHours.toFixed(1)} / {totalEstimatedHours.toFixed(1)}</div>
            <p className="text-xs text-muted-foreground">total hours logged</p>
            <Progress value={hoursPercentage} className="mt-2 h-2" />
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
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="font-headline text-xl">Hours Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "var(--radius)",
                  }}
                />
                <Bar dataKey="Estimated" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Logged" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
