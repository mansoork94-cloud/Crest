'use client';

import type { Project, Task, WorkLog, WorkScope } from '@/lib/types';
import { useState } from 'react';
import TaskList from '../tasks/task-list';
import TaskDetails from '../tasks/task-details';
import AddTaskDialog from '../tasks/add-task-dialog';
import LogWorkDialog from '../tasks/log-work-dialog';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';
import { Button } from '../ui/button';
import { ArrowLeft } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Progress } from '../ui/progress';

interface WorkScopeDashboardProps {
  project: Project;
  workScope: WorkScope;
}

export default function WorkScopeDashboard({ project, workScope }: WorkScopeDashboardProps) {
  const { updateProject } = useProjects();
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [taskToLog, setTaskToLog] = useState<Task | null>(null);
  const [logToEdit, setLogToEdit] = useState<{ task: Task, log: WorkLog } | null>(null);
  const { toast } = useToast();

  const handleTaskUpdate = (updatedTask: Task) => {
    const taskWithStatusCheck = { ...updatedTask };
    const originalTask = workScope.tasks.find(t => t.id === updatedTask.id);

    const workProgressChanged = originalTask && (updatedTask.loggedHours !== originalTask.loggedHours || updatedTask.quantityDone !== originalTask.quantityDone);
    
    if (updatedTask.workLogs && updatedTask.workLogs.length === 0) {
        taskWithStatusCheck.status = 'To-do';
        taskWithStatusCheck.startDate = undefined;
    }
    else if (workProgressChanged) {
        if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        } else {
            taskWithStatusCheck.status = 'In Progress';
        }
    } 
    else {
        if (taskWithStatusCheck.workLogs && taskWithStatusCheck.workLogs.length > 0 && taskWithStatusCheck.status === 'To-do') {
            taskWithStatusCheck.status = 'In Progress';
        }
        else if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        }
    }

    const newTasks = workScope.tasks.map(t => t.id === taskWithStatusCheck.id ? taskWithStatusCheck : t);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    updateProject(updatedProject);
    
    if (selectedTask?.id === taskWithStatusCheck.id) {
        setSelectedTask(taskWithStatusCheck);
    }
  };

  const handleAddTask = (newTaskData: Omit<Task, 'id' | 'loggedHours' | 'quantityDone'>) => {
    const newTask: Task = {
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        loggedHours: 0,
        quantityDone: 0,
        ...newTaskData,
        updatedAt: new Date().toISOString(),
    };
    
    const newWorkScope = { ...workScope, tasks: [...workScope.tasks, newTask] };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
  };

  const handleLogWork = (task: Task, newLogsData: Omit<WorkLog, 'id'>[]) => {
    if (newLogsData.length === 0) return;

    const newLogs: WorkLog[] = newLogsData.map((logData, index) => ({
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}-${index}`,
        ...logData,
    }));

    const existingLogs = task.workLogs || [];

    const newQuantityTotal = newLogs.reduce((sum, log) => sum + (log.quantityDone || 0), 0);
    const currentTotalQuantityDone = task.quantityDone || 0;

    if (task.quantity != null && newQuantityTotal > 0 && (currentTotalQuantityDone + newQuantityTotal > task.quantity)) {
        toast({
            variant: 'destructive',
            title: 'Quantity Exceeded',
            description: `Logging this amount would exceed the total quantity. You can log up to ${task.quantity - currentTotalQuantityDone} more.`,
        });
        return;
    }

    const allLogs = [...existingLogs, ...newLogs];
    const totalLoggedHours = allLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = allLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

    const earliestNewLog = newLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];

    const updatedTask: Task = {
        ...task,
        workLogs: allLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: task.startDate || (earliestNewLog ? earliestNewLog.date : undefined),
    };

    handleTaskUpdate(updatedTask);

    toast({
        title: "Work Logged",
        description: `Logged work for ${newLogs.length} employee(s).`,
    });
};

  const handleUpdateLog = (task: Task, updatedLog: WorkLog) => {
    if (task.quantity != null && logToEdit) {
      const oldQuantityForLog = logToEdit.log.quantityDone || 0;
      const newQuantityForLog = updatedLog.quantityDone || 0;
      const currentTotalQuantityDone = task.quantityDone || 0;
      const newTotalQuantity = currentTotalQuantityDone - oldQuantityForLog + newQuantityForLog;

      if (newTotalQuantity > task.quantity) {
        toast({
          variant: 'destructive',
          title: 'Quantity Exceeded',
          description: `This update would exceed the total quantity. You can add up to ${task.quantity - (currentTotalQuantityDone - oldQuantityForLog)} more.`,
        });
        return;
      }
    }

    const newLogs = (task.workLogs || []).map(l => (l.id === updatedLog.id ? updatedLog : l));
    const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

    const earliestLog = newLogs.length > 0 
        ? newLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0] 
        : null;

    const updatedTask: Task = {
        ...task,
        workLogs: newLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: earliestLog ? earliestLog.date : undefined,
    };
    
    handleTaskUpdate(updatedTask);

    toast({
        title: "Work Log Updated",
        description: `The work log has been successfully updated.`,
    });
    setLogToEdit(null);
  };

  const handleDeleteLog = (task: Task, logId: string) => {
    const newLogs = (task.workLogs || []).filter(l => l.id !== logId);
    const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);
    
    const earliestLog = newLogs.length > 0 
        ? newLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0] 
        : null;
    
    const updatedTask = {
        ...task,
        workLogs: newLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: earliestLog ? earliestLog.date : undefined,
    };

    handleTaskUpdate(updatedTask);
    window.location.reload();
  };

  const handleEditLog = (task: Task, log: WorkLog) => {
    setLogToEdit({ task, log });
  };

  const handleTaskDelete = (taskId: string) => {
    const newTasks = workScope.tasks.filter(t => t.id !== taskId);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
    setSelectedTask(null);
    window.location.reload();
  };
  
  const completionPercentage = workScope.tasks.length > 0 ? (workScope.tasks.filter(t=>t.status === 'Done').length / workScope.tasks.length) * 100 : 0;

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
            <Button variant="ghost" asChild className="mb-4">
                <Link href={`/projects/${project.id}`}>
                    <ArrowLeft />
                    Back to {project.name}
                </Link>
            </Button>
            <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
                <div>
                    <h1 className="text-3xl font-headline font-bold text-foreground">{workScope.name}</h1>
                    <p className="mt-1 text-muted-foreground max-w-2xl">{workScope.description}</p>
                </div>
            </div>
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Work Scope Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <Progress value={completionPercentage} className="h-4" />
                <p className="text-sm text-muted-foreground mt-2">{completionPercentage.toFixed(0)}% of tasks completed.</p>
              </CardContent>
            </Card>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <div className="max-w-7xl mx-auto">
            <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-headline font-bold">Tasks</h2>
                    <AddTaskDialog onAddTask={handleAddTask} />
                </div>
                <TaskList
                  tasks={workScope.tasks}
                  onSelectTask={setSelectedTask}
                  onLogWorkClick={setTaskToLog}
                  onDeleteTask={handleTaskDelete}
                />
            </div>
        </div>
      </div>

      <TaskDetails 
        task={selectedTask} 
        onOpenChange={(isOpen) => !isOpen && setSelectedTask(null)}
        onUpdateTask={handleTaskUpdate}
        onDeleteTask={handleTaskDelete}
        onEditLog={handleEditLog}
        onDeleteLog={handleDeleteLog}
      />

      <LogWorkDialog
        task={taskToLog || logToEdit?.task || null}
        logToEdit={logToEdit?.log}
        open={!!taskToLog || !!logToEdit}
        onOpenChange={() => {
            setTaskToLog(null);
            setLogToEdit(null);
        }}
        onLogWork={handleLogWork}
        onUpdateLog={handleUpdateLog}
      />
    </div>
  );
}
