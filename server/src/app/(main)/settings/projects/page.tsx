'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle, ArrowRight, MoreHorizontal, Trash2, ArrowLeft, Loader2, FolderKanban } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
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
import type { Project } from '@/lib/types';
import { useAuth } from '@/firebase';

export default function ManageProjectsPage() {
  const { projects, isLoading, deleteProject } = useProjects();
  const { profile } = useAuth();
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (projectToDelete) {
        setIsDeleting(true);
        deleteProject(projectToDelete.id);
        setIsDeleting(false);
        setProjectToDelete(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <CardTitle>
                <Skeleton className="h-7 w-36" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Manage Projects"
        subtitle="Master overview to create, inspect, and clean up projects across the organization."
        badge={`${projects.length} Total`}
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              asChild
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href="/settings">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Settings
              </Link>
            </Button>
            {profile?.role === 'admin' && (
              <Button asChild className="rounded-xl h-9 px-4 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs">
                <Link href="/projects/new">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Create Project
                </Link>
              </Button>
            )}
          </>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <CardTitle className="text-base font-bold text-[#2e5b3e]">All Projects</CardTitle>
            <CardDescription className="text-xs text-gray-500">Create, edit, and delete projects from this panel.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
            <Table>
                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent">
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-5">Name</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Category</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Client</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Description</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5 text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {projects.map(project => (
                        <TableRow key={project.id} className="hover:bg-emerald-50/30">
                            <TableCell className="pl-5 font-semibold text-xs sm:text-sm text-gray-900">
                                <Link href={`/projects/${project.id}`} className="hover:text-[#2e5b3e] hover:underline">
                                    {project.name}
                                </Link>
                            </TableCell>
                            <TableCell className="text-xs text-gray-700">{project.category}</TableCell>
                            <TableCell className="text-xs text-gray-700">{project.clientName || 'N/A'}</TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-xs truncate">{project.description}</TableCell>
                            <TableCell className="pr-5 text-right">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-8 w-8">
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="rounded-xl">
                                        <DropdownMenuItem asChild>
                                            <Link href={`/projects/${project.id}`}>
                                                <ArrowRight className="mr-2 h-4 w-4" />
                                                View Project
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setProjectToDelete(project)} className="text-destructive focus:text-destructive">
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </CardContent>
      </Card>

      <AlertDialog open={!!projectToDelete} onOpenChange={() => !isDeleting && setProjectToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This will permanently delete the project "{projectToDelete?.name}". This action cannot be undone.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isDeleting ? 'Deleting...' : 'Delete'}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
