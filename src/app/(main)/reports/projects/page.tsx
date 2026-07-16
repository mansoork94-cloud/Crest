
'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, FileText, Search, Columns, ArrowUp, ArrowDown } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/firebase';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Project } from '@/lib/types';

export default function ProjectReportsPage() {
    const { projects, isLoading: isProjectsLoading } = useProjects();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if (!isAuthLoading && profile && !['admin', 'manager'].includes(profile.role)) {
            router.push('/reports');
        }
    }, [profile, isAuthLoading, router]);
    
    type SortableKey = keyof Project;
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'createdAt',
      direction: 'descending'
    });

    const [columnVisibility, setColumnVisibility] = useState({
      client: true,
      category: true,
      createdAt: true,
      progress: true,
    });

    const filteredAndSortedProjects = useMemo(() => {
        let filtered = projects;
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(p => 
                p.name.toLowerCase().includes(lower) || 
                p.clientName.toLowerCase().includes(lower) ||
                p.category.toLowerCase().includes(lower)
            );
        }

        if (sortConfig !== null) {
            filtered = [...filtered].sort((a, b) => {
                const aValue = a[sortConfig.key] || '';
                const bValue = b[sortConfig.key] || '';
                if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
                return 0;
            });
        }
        return filtered;
    }, [projects, searchTerm, sortConfig]);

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
    };

    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = 1 + visibleColumnsCount;

    if (isAuthLoading || isProjectsLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return <Skeleton className="h-screen w-full" />;
    }

    return (
        <div>
            <Button variant="ghost" onClick={() => router.back()} className="mb-6">
                <ArrowLeft />
                Back
            </Button>
            <Card>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <div>
                      <CardTitle>Project Reports</CardTitle>
                      <CardDescription>Select a project to view its detailed report.</CardDescription>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline">
                          <Columns className="mr-2 h-4 w-4" /> Columns
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {Object.keys(columnVisibility).map((key) => (
                          <DropdownMenuCheckboxItem
                            key={key}
                            className="capitalize"
                            checked={columnVisibility[key as keyof typeof columnVisibility]}
                            onCheckedChange={(value) =>
                              setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                            }
                          >
                            {key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by name, client, or category..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    <Button variant="ghost" onClick={() => requestSort('name')} className="-ml-4 hover:bg-transparent font-bold">
                                        Project Name {getSortIndicator('name')}
                                    </Button>
                                </TableHead>
                                {columnVisibility.client && (
                                    <TableHead>
                                        <Button variant="ghost" onClick={() => requestSort('clientName')} className="-ml-4 hover:bg-transparent font-bold">
                                            Client {getSortIndicator('clientName')}
                                        </Button>
                                    </TableHead>
                                )}
                                {columnVisibility.category && (
                                    <TableHead>
                                        <Button variant="ghost" onClick={() => requestSort('category')} className="-ml-4 hover:bg-transparent font-bold">
                                            Category {getSortIndicator('category')}
                                        </Button>
                                    </TableHead>
                                )}
                                {columnVisibility.progress && <TableHead className="font-bold">Progress</TableHead>}
                                {columnVisibility.createdAt && (
                                    <TableHead>
                                        <Button variant="ghost" onClick={() => requestSort('createdAt')} className="-ml-4 hover:bg-transparent font-bold">
                                            Created At {getSortIndicator('createdAt')}
                                        </Button>
                                    </TableHead>
                                )}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredAndSortedProjects.length > 0 ? filteredAndSortedProjects.map(p => {
                                let completionPercentage = 0;
                                if (!p.allowMultipleSites) {
                                    const tasks = p.workScopes.flatMap(ws => ws.tasks || []);
                                    const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                                    if (totalQty > 0) completionPercentage = (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
                                    else completionPercentage = tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                                } else {
                                    const sites = p.projectSites || [];
                                    if (sites.length > 0) {
                                        const siteProgresses = sites.map(s => {
                                            const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
                                            const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                                            if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
                                            return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                                        });
                                        completionPercentage = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
                                    }
                                }

                                return (
                                    <TableRow key={p.id} onClick={() => router.push(`/reports/projects/${p.id}`)} className="cursor-pointer">
                                        <TableCell className="font-medium">{p.name}</TableCell>
                                        {columnVisibility.client && <TableCell>{p.clientName}</TableCell>}
                                        {columnVisibility.category && <TableCell>{p.category}</TableCell>}
                                        {columnVisibility.progress && (
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Progress value={completionPercentage} className="h-2 w-24" />
                                                    <span className="text-xs">{completionPercentage.toFixed(0)}%</span>
                                                </div>
                                            </TableCell>
                                        )}
                                        {columnVisibility.createdAt && (
                                            <TableCell className="text-sm">
                                                {p.createdAt ? format(new Date(p.createdAt), 'MMM dd, yyyy') : 'N/A'}
                                            </TableCell>
                                        )}
                                    </TableRow>
                                );
                            }) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center h-24">No projects found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
