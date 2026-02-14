'use client';

import * as React from 'react';
import type { Project, Task } from '@/lib/types';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Edit, Trash2, ChevronDown, ChevronRight, ArrowUp, ArrowDown, PlusCircle } from 'lucide-react';
import { Progress } from '../ui/progress';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useState, useMemo } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '../ui/checkbox';
import TaskList from '../tasks/task-list';
import { useProjects } from '@/context/projects-context';
import { useRouter } from 'next/navigation';
import AddTaskDialog from '../tasks/add-task-dialog';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

interface WorkScopeListProps {
  project: Project;
  onDeleteWorkScopes: (workScopeIds: string[]) => void;
  canManage: boolean;
}

export default function WorkScopeList({ project, onDeleteWorkScopes, canManage }: WorkScopeListProps) {
  const [selectedWorkScopeIds, setSelectedWorkScopeIds] = useState<string[]>([]);
  const [expandedScopeIds, setExpandedScopeIds] = useState<string[]>([]);
  const { updateProject } = useProjects();
  const router = useRouter();

  type SortableKey = 'name' | 'description' | 'tasks' | 'progress';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>(null);

  const isDirty = selectedWorkScopeIds.length > 0;
  useLeavePrompt(isDirty);

  const toggleExpand = (scopeId: string) => {
    setExpandedScopeIds(prev =>
      prev.includes(scopeId) ? prev.filter(id => id !== scopeId) : [...prev, scopeId]
    );
  };

  const sortedWorkScopes = useMemo(() => {
    let sortableItems = [...(project.workScopes || [])];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        let aValue, bValue;
        
        switch (sortConfig.key) {
          case 'tasks':
            aValue = a.tasks.length;
            bValue = b.tasks.length;
            break;
          case 'progress':
            const totalQuantityA = a.tasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
            const totalQuantityDoneA = a.tasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
            aValue = totalQuantityA > 0 ? (totalQuantityDoneA / totalQuantityA) * 100 : 0;
            
            const totalQuantityB = b.tasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
            const totalQuantityDoneB = b.tasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
            bValue = totalQuantityB > 0 ? (totalQuantityDoneB / totalQuantityB) * 100 : 0;
            break;
          default:
            aValue = a[sortConfig.key as keyof typeof a];
            bValue = b[sortConfig.key as keyof typeof b];
        }

        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [project.workScopes, sortConfig]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  }

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedWorkScopeIds(sortedWorkScopes.map(ws => ws.id) || []);
    } else {
      setSelectedWorkScopeIds([]);
    }
  };

  const handleSelect = (workScopeId: string, checked: boolean) => {
    setSelectedWorkScopeIds(prev =>
      checked ? [...prev, workScopeId] : prev.filter(id => id !== workScopeId)
    );
  };
  
  const handleAddTask = (workScopeId: string, newTaskData: Omit<Task, 'id' | 'quantityDone'>) => {
    const newTask: Task = {
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        quantityDone: 0,
        ...newTaskData,
        updatedAt: new Date().toISOString(),
    };
    
    const newWorkScopes = project.workScopes.map(ws => {
        if (ws.id === workScopeId) {
            return { ...ws, tasks: [...ws.tasks, newTask] };
        }
        return ws;
    });

    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    updateProject(updatedProject);
  };

  const numSelected = selectedWorkScopeIds.length;
  const allSelected = sortedWorkScopes.length > 0 && numSelected === sortedWorkScopes.length;
  const isIndeterminate = numSelected > 0 && numSelected < sortedWorkScopes.length;
  
  const handleDeleteTasks = (workScopeId: string, taskIds: string[]) => {
    const newWorkScopes = project.workScopes.map(ws => {
      if (ws.id === workScopeId) {
        const newTasks = ws.tasks.filter(t => !taskIds.includes(t.id));
        return { ...ws, tasks: newTasks };
      }
      return ws;
    });
    updateProject({ ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() });
  };


  if (!project.workScopes || project.workScopes.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed rounded-lg">
        <p className="text-muted-foreground">No work scopes have been created for this project yet.</p>
      </div>
    );
  }
  
  const colSpan = canManage ? 8 : 6;

  return (
    <>
      <div className="flex items-center justify-end py-4">
        {canManage && numSelected > 0 && (
          <div className="flex items-center justify-between bg-muted p-2 rounded-md border w-full">
              <span className="text-sm font-medium pl-2">{numSelected} work scope{numSelected > 1 ? 's' : ''} selected</span>
              <AlertDialog>
                  <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm">
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete Selected
                      </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                      <AlertDialogHeader>
                          <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                          <AlertDialogDescription>
                              This will permanently delete the {numSelected} selected work scopes and all their tasks. This action cannot be undone.
                          </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => {
                              onDeleteWorkScopes(selectedWorkScopeIds);
                              setSelectedWorkScopeIds([]);
                          }}>
                              Delete
                          </AlertDialogAction>
                      </AlertDialogFooter>
                  </AlertDialogContent>
              </AlertDialog>
          </div>
        )}
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-[50px] px-4">
                    <Checkbox
                      checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                      onCheckedChange={handleSelectAll}
                      aria-label="Select all work scopes"
                    />
                  </TableHead>
                )}
                <TableHead className="w-[40px] px-2"></TableHead>
                <TableHead><Button variant="ghost" onClick={() => {}}>No.</Button></TableHead>
                <TableHead><Button variant="ghost" onClick={() => requestSort('name')}>Name {getSortIndicator('name')}</Button></TableHead>
                <TableHead><Button variant="ghost" onClick={() => requestSort('description')}>Description {getSortIndicator('description')}</Button></TableHead>
                <TableHead><Button variant="ghost" onClick={() => requestSort('tasks')}>Tasks {getSortIndicator('tasks')}</Button></TableHead>
                <TableHead className="w-[200px]"><Button variant="ghost" onClick={() => requestSort('progress')}>Progress {getSortIndicator('progress')}</Button></TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedWorkScopes.map((ws, index) => {
                const totalTasks = ws.tasks.length;
                const totalQuantity = ws.tasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                const totalQuantityDone = ws.tasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                const completionPercentage = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : 0;
                const isExpanded = expandedScopeIds.includes(ws.id);

                return (
                  <React.Fragment key={ws.id}>
                    <TableRow 
                      data-state={selectedWorkScopeIds.includes(ws.id) ? "selected" : ""}
                      onClick={() => router.push(`/projects/${project.id}/work-scopes/${ws.id}`)}
                      className="cursor-pointer"
                    >
                      {canManage && (
                        <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={selectedWorkScopeIds.includes(ws.id)}
                            onCheckedChange={(checked) => handleSelect(ws.id, !!checked)}
                            aria-label={`Select work scope "${ws.name}"`}
                          />
                        </TableCell>
                      )}
                       <TableCell className="px-2" onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" onClick={() => toggleExpand(ws.id)} disabled={ws.tasks.length === 0}>
                           {ws.tasks.length > 0 ? (isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : null}
                        </Button>
                      </TableCell>
                      <TableCell className="font-medium">{index + 1}</TableCell>
                      <TableCell className="font-medium">
                        {ws.name}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                        {ws.description}
                      </TableCell>
                      <TableCell>{totalTasks}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={completionPercentage} className="h-2 w-full" />
                          <span className="text-xs font-semibold w-10 text-right">{completionPercentage.toFixed(0)}%</span>
                        </div>
                      </TableCell>
                      {canManage && (
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                              <Button asChild variant="ghost" size="icon" disabled={numSelected > 0}>
                                  <Link href={`/projects/${project.id}/work-scopes/${ws.id}/edit`}>
                                      <Edit className="h-4 w-4" />
                                  </Link>
                              </Button>
                          </TableCell>
                      )}
                    </TableRow>
                    {isExpanded && (
                       <TableRow>
                         <TableCell colSpan={colSpan} className="p-0">
                           <div className="p-4 bg-muted/50">
                             <div className="flex justify-between items-center mb-4">
                               <h4 className="font-bold ml-2">Tasks for {ws.name}</h4>
                               {canManage && <AddTaskDialog onAddTask={(taskData) => handleAddTask(ws.id, taskData)} />}
                             </div>
                             <TaskList
                                tasks={ws.tasks}
                                projectId={project.id}
                                workScopeId={ws.id}
                                onDeleteTasks={(taskIds) => handleDeleteTasks(ws.id, taskIds)}
                                canManage={canManage}
                              />
                           </div>
                         </TableCell>
                       </TableRow>
                    )}
                  </React.Fragment>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
