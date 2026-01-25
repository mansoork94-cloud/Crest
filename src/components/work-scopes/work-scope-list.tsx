'use client';

import type { Project, WorkScope } from '@/lib/types';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowRight, Edit, MoreVertical, Trash2 } from 'lucide-react';
import { Progress } from '../ui/progress';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface WorkScopeListProps {
  project: Project;
  onDeleteWorkScope: (workScopeId: string) => void;
}

export default function WorkScopeList({ project, onDeleteWorkScope }: WorkScopeListProps) {
  const [scopeToDelete, setScopeToDelete] = useState<WorkScope | null>(null);

  if (!project.workScopes || project.workScopes.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed rounded-lg">
        <p className="text-muted-foreground">No work scopes have been created for this project yet.</p>
      </div>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Tasks</TableHead>
                <TableHead className="w-[200px]">Progress</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {project.workScopes.map(ws => {
                const totalTasks = ws.tasks.length;
                const completedTasks = ws.tasks.filter(t => t.status === 'Done').length;
                const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

                return (
                  <TableRow key={ws.id}>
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
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                           <DropdownMenuItem asChild>
                              <Link href={`/projects/${project.id}/work-scopes/${ws.id}`}>
                                <ArrowRight className="mr-2 h-4 w-4" />
                                View
                              </Link>
                            </DropdownMenuItem>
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
              This will permanently delete the "{scopeToDelete?.name}" work scope and all its tasks. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (scopeToDelete) onDeleteWorkScope(scopeToDelete.id)
            }}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
