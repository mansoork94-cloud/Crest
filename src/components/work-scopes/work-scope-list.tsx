'use client';

import type { Project, WorkScope } from '@/lib/types';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MoreHorizontal, Edit, Trash2 } from 'lucide-react';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface WorkScopeListProps {
  project: Project;
  onDeleteWorkScopes: (workScopeIds: string[]) => void;
  canManage: boolean;
}

export default function WorkScopeList({ project, onDeleteWorkScopes, canManage }: WorkScopeListProps) {
  const [selectedWorkScopeIds, setSelectedWorkScopeIds] = useState<string[]>([]);
  const [scopeToDelete, setScopeToDelete] = useState<WorkScope | null>(null);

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

  const handleDelete = () => {
    if (scopeToDelete) {
        onDeleteWorkScopes([scopeToDelete.id]);
        setScopeToDelete(null);
    }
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
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Tasks</TableHead>
                <TableHead className="w-[200px]">Progress</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {project.workScopes.map(ws => {
                const totalTasks = ws.tasks.length;
                const completedTasks = ws.tasks.filter(t => t.status === 'Done').length;
                const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

                return (
                  <TableRow 
                    key={ws.id}
                    data-state={selectedWorkScopeIds.includes(ws.id) ? "selected" : ""}
                  >
                     {canManage && (
                      <TableCell className="px-4">
                        <Checkbox
                          checked={selectedWorkScopeIds.includes(ws.id)}
                          onCheckedChange={(checked) => handleSelect(ws.id, !!checked)}
                          aria-label={`Select work scope "${ws.name}"`}
                        />
                      </TableCell>
                     )}
                    <TableCell className="font-medium">
                      <Link href={`/projects/${project.id}/work-scopes/${ws.id}`} className="hover:underline">
                        {ws.name}
                      </Link>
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
                        <TableCell className="text-right">
                             <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" disabled={numSelected > 0}>
                                        <MoreHorizontal />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem asChild>
                                        <Link href={`/projects/${project.id}/work-scopes/${ws.id}/edit`}>
                                            <Edit className="mr-2 h-4 w-4" />
                                            Edit
                                        </Link>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setScopeToDelete(ws)} className="text-destructive focus:text-destructive">
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <AlertDialog open={!!scopeToDelete} onOpenChange={() => setScopeToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This will permanently delete the work scope "{scopeToDelete?.name}" and all of its tasks. This action cannot be undone.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete}>
                    Delete
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
