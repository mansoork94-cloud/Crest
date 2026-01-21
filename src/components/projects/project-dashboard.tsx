'use client';

import type { Project, Task } from '@/lib/types';
import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import ProjectStats from './project-stats';
import TaskList from '../tasks/task-list';
import TaskDetails from '../tasks/task-details';
import CompletionPrediction from './completion-prediction';

export default function ProjectDashboard({ project }: { project: Project }) {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  // This would in reality be a mutation
  const handleTaskUpdate = (updatedTask: Task) => {
    const taskIndex = project.tasks.findIndex(t => t.id === updatedTask.id);
    if (taskIndex !== -1) {
      project.tasks[taskIndex] = updatedTask;
    }
    setSelectedTask(updatedTask);
  };

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
            <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
                <div>
                    <h1 className="text-3xl font-headline font-bold text-foreground">{project.name}</h1>
                    <p className="mt-1 text-muted-foreground max-w-2xl">{project.description}</p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex -space-x-2 overflow-hidden">
                        {project.team.map(member => (
                            <Avatar key={member.id} className="border-2 border-card">
                                <AvatarImage src={member.avatarUrl} alt={member.name} />
                                <AvatarFallback>{member.name.charAt(0)}</AvatarFallback>
                            </Avatar>
                        ))}
                    </div>
                    <CompletionPrediction project={project} />
                </div>
            </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <div className="max-w-7xl mx-auto">
            <ProjectStats project={project} />
            <div className="mt-6">
                <TaskList tasks={project.tasks} onSelectTask={setSelectedTask} />
            </div>
        </div>
      </main>

      <TaskDetails 
        task={selectedTask} 
        onOpenChange={(isOpen) => !isOpen && setSelectedTask(null)}
        onUpdateTask={handleTaskUpdate}
      />
    </div>
  );
}
