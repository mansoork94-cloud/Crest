'use client';

import * as React from 'react';
import type { Project } from '@/lib/types';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Edit, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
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
import { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '../ui/checkbox';
import TaskList from '../tasks/task-list';
import { useProjects } from '@/context/projects-context';
import { useRouter } from 'next/navigation';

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

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedWorkScopeIds(project.workScopes?.map(ws => ws.id) || []);
    } else {
      setSelectedWorkScopeIds([]);
    }
  };

  const handleSelect = (workScopeId: string, checked: boolean) => {
    setSelectedWorkScopeIds(prev =>
      checked ? [...prev, workScopeId] : prev.filter(id => id !== workScopeId)
    );
  };
  
  const numSelected = selectedWorkScopeIds.length;
  const allSelected = project.workScopes && project.workScopes.length > 0 && numSelected === project.workScopes.length;
  const isIndeterminate = numSelected > 0 && numSelected < (project.workScopes?.length || 0);

  const toggleExpand = (workScopeId: string) => {
    setExpandedScopeIds(prev =>
      prev.includes(workScopeId)
        ? prev.filter(id => id !== workScopeId)
        : [...prev, workScopeId]
    );
  };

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

  return (
    <>
       {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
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
                <TableHead>No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Tasks</TableHead>
                <TableHead className="w-[200px]">Progress</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {project.workScopes.map((ws, index) => {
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
                         <TableCell colSpan={canManage ? 8 : 7} className="p-0">
                           <div className="p-4 bg-muted/50">
                             <h4 className="font-bold mb-4 ml-2">Tasks for {ws.name}</h4>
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
