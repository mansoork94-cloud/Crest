'use client';

import type { Project, Task, WorkLog } from '@/lib/types';
import { useState, useEffect } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import ProjectStats from './project-stats';
import TaskList from '../tasks/task-list';
import TaskDetails from '../tasks/task-details';
import CompletionPrediction from './completion-prediction';
import AddTaskDialog from '../tasks/add-task-dialog';
import { Button } from '@/components/ui/button';
import { Edit } from 'lucide-react';
import EditProjectDialog from './edit-project-dialog';
import DailyProgressDialog from './daily-progress-dialog';
import LogWorkDialog from '../tasks/log-work-dialog';
import { useToast } from '@/hooks/use-toast';
import DailyUpdate from './daily-update';


interface ProjectDashboardProps {
  project: Project;
  setProjects: React.Dispatch<React.SetStateAction<Project[]>>;
}

export default function ProjectDashboard({ project, setProjects }: ProjectDashboardProps) {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [currentProject, setCurrentProject] = useState(project);
  const [showAddTaskDialog, setShowAddTaskDialog] = useState(false);
  const [showEditProjectDialog, setShowEditProjectDialog] = useState(false);
  const [taskToLog, setTaskToLog] = useState<Task | null>(null);
  const [logToEdit, setLogToEdit] = useState<{ task: Task, log: WorkLog } | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    setCurrentProject(project);
  }, [project]);

  const updateProject = (updatedProject: Project) => {
    setCurrentProject(updatedProject);
    setProjects(prevProjects => 
      prevProjects.map(p => p.id === updatedProject.id ? updatedProject : p)
    );
  }

  const handleTaskUpdate = (updatedTask: Task) => {
    const taskWithStatusCheck = { ...updatedTask };
    const originalTask = currentProject.tasks.find(t => t.id === updatedTask.id);

    // True if work was just logged/edited/deleted
    const workProgressChanged = originalTask && (updatedTask.loggedHours !== originalTask.loggedHours || updatedTask.quantityDone !== originalTask.quantityDone);
    
    // If all logs are deleted, reset status and start date
    if (updatedTask.workLogs && updatedTask.workLogs.length === 0) {
        taskWithStatusCheck.status = 'To-do';
        taskWithStatusCheck.startDate = undefined;
    }
    // Strict status update if work was just logged
    else if (workProgressChanged) {
        if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        } else {
            taskWithStatusCheck.status = 'In Progress';
        }
    } 
    // Handle manual edits from details pane
    else {
        // Prevent manual revert to 'To-do' if work has been logged
        if (taskWithStatusCheck.workLogs && taskWithStatusCheck.workLogs.length > 0 && taskWithStatusCheck.status === 'To-do') {
            taskWithStatusCheck.status = 'In Progress';
        }
        // Also check if a manual edit of 'quantity' makes the task complete
        else if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        }
    }

    const newTasks = currentProject.tasks.map(t => t.id === taskWithStatusCheck.id ? taskWithStatusCheck : t);
    const updatedProject = { ...currentProject, tasks: newTasks, updatedAt: new Date().toISOString() };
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
    const updatedProject = { ...currentProject, tasks: [...currentProject.tasks, newTask] };
    updateProject(updatedProject);
  };

  const handleProjectUpdate = (updatedData: Pick<Project, 'name' | 'description'>) => {
    const updatedProject = { ...currentProject, ...updatedData };
    updateProject(updatedProject);
  };

  const handleLogWork = (task: Task, newLog: WorkLog) => {
    const existingLogs = task.workLogs || [];
    const newLogs = [...existingLogs, newLog];
    const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

    const updatedTask: Task = {
        ...task,
        workLogs: newLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: (existingLogs.length === 0) ? newLog.date : task.startDate
    };
    
    handleTaskUpdate(updatedTask);

    toast({
        title: "Work Logged",
        description: `Logged ${newLog.hours.toFixed(2)} hours for "${task.name}".`,
    });
  };

  const handleUpdateLog = (task: Task, updatedLog: WorkLog) => {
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
    toast({
        title: 'Work Log Deleted',
        description: 'The work log has been removed.',
    });
  };

  const handleEditLog = (task: Task, log: WorkLog) => {
    setLogToEdit({ task, log });
  };

  const handleTaskDelete = (taskId: string) => {
    const updatedTasks = currentProject.tasks.filter(t => t.id !== taskId);
    const updatedProject = { ...currentProject, tasks: updatedTasks };
    updateProject(updatedProject);
    setSelectedTask(null);
    toast({
      title: 'Task Deleted',
      description: 'The task has been successfully deleted.',
    });
  };

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
            <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
                <div>
                    <h1 className="text-3xl font-headline font-bold text-foreground">{currentProject.name}</h1>
                    <p className="mt-1 text-muted-foreground max-w-2xl">{currentProject.description}</p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex -space-x-2 overflow-hidden">
                        {currentProject.team.map(member => (
                            <Avatar key={member.id} className="border-2 border-card">
                                <AvatarImage src={member.avatarUrl} alt={member.name} />
                                <AvatarFallback>{member.name.charAt(0)}</AvatarFallback>
                            </Avatar>
                        ))}
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setShowEditProjectDialog(true)}>
                        <Edit />
                        <span>Edit</span>
                    </Button>
                    <DailyProgressDialog project={currentProject} />
                    <DailyUpdate project={currentProject} />
                    <CompletionPrediction project={currentProject} />
                </div>
            </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <div className="max-w-7xl mx-auto">
            <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-headline font-bold">Tasks</h2>
                    <AddTaskDialog onAddTask={handleAddTask} />
                </div>
                <TaskList
                  tasks={currentProject.tasks}
                  onSelectTask={setSelectedTask}
                  onLogWorkClick={setTaskToLog}
                  onDeleteTask={handleTaskDelete}
                />
            </div>
            <ProjectStats project={currentProject} />
        </div>
      </main>

      <TaskDetails 
        task={selectedTask} 
        onOpenChange={(isOpen) => !isOpen && setSelectedTask(null)}
        onUpdateTask={handleTaskUpdate}
        onDeleteTask={handleTaskDelete}
        onEditLog={handleEditLog}
        onDeleteLog={handleDeleteLog}
      />
      <EditProjectDialog
        open={showEditProjectDialog}
        onOpenChange={setShowEditProjectDialog}
        project={currentProject}
        onUpdateProject={handleProjectUpdate}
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
