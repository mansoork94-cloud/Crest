
'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Search, Columns, ArrowUp, ArrowDown, FolderKanban, CheckCircle2, Activity, TrendingUp } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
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

function computeProjectCompletion(p: Project): number {
  if (!p.allowMultipleSites) {
    const tasks = (p.workScopes || []).flatMap(ws => ws.tasks || []);
    const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
    if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
    return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
  }
  const sites = p.projectSites || [];
  if (sites.length === 0) return 0;
  const siteProgresses = sites.map(s => {
    const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
    const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
    if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
    return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
  });
  return siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
}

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
      return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
    };

    const kpis = useMemo(() => {
      const total = projects.length;
      const completions = projects.map(computeProjectCompletion);
      const completed = completions.filter(c => c >= 100).length;
      const inProgress = total - completed;
      const avg = total > 0 ? Math.round(completions.reduce((a, b) => a + b, 0) / total) : 0;
      return { total, completed, inProgress, avg };
    }, [projects]);

    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = 1 + visibleColumnsCount;

    if (isAuthLoading || isProjectsLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <MatrixKpiGrid>
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
                </MatrixKpiGrid>
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Project Reports"
                subtitle="Select a project to inspect detailed deliverables, progress metrics, and service logs."
                badge={`${projects.length} Total`}
                icon={<FolderKanban className="h-5 w-5" />}
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                    >
                        <Link href="/reports">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back to Reports
                        </Link>
                    </Button>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Total Projects"
                    value={kpis.total}
                    icon={<FolderKanban className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="In Progress"
                    value={kpis.inProgress}
                    icon={<Activity className="h-4.5 w-4.5" />}
                    valueClassName="text-amber-700"
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
                <MatrixKpiCard
                    label="Completed"
                    value={kpis.completed}
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="Avg Completion"
                    value={`${kpis.avg}%`}
                    icon={<TrendingUp className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
            </MatrixKpiGrid>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                        <FolderKanban className="h-4.5 w-4.5" />
                      </div>
                      Project Portfolio Matrix
                    </CardTitle>
                    <div className="flex items-center gap-2.5">
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                        <Input
                          placeholder="Search by name, client, or category..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                        />
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="h-9 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                            <Columns className="h-3.5 w-3.5" /> Columns
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="rounded-xl">
                          <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          {Object.keys(columnVisibility).map((key) => (
                            <DropdownMenuCheckboxItem
                              key={key}
                              className="capitalize text-xs rounded-lg"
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
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                            <TableRow className="hover:bg-transparent border-none">
                                <TableHead className="py-2.5 pl-4 h-9">
                                    <Button variant="ghost" size="sm" onClick={() => requestSort('name')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                        Project Name {getSortIndicator('name')}
                                    </Button>
                                </TableHead>
                                {columnVisibility.client && (
                                    <TableHead className="py-2.5 h-9">
                                        <Button variant="ghost" size="sm" onClick={() => requestSort('clientName')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                            Client {getSortIndicator('clientName')}
                                        </Button>
                                    </TableHead>
                                )}
                                {columnVisibility.category && (
                                    <TableHead className="py-2.5 h-9">
                                        <Button variant="ghost" size="sm" onClick={() => requestSort('category')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                            Category {getSortIndicator('category')}
                                        </Button>
                                    </TableHead>
                                )}
                                {columnVisibility.progress && (
                                    <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                                        Progress
                                    </TableHead>
                                )}
                                {columnVisibility.createdAt && (
                                    <TableHead className="py-2.5 pr-5 h-9">
                                        <Button variant="ghost" size="sm" onClick={() => requestSort('createdAt')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                            Created At {getSortIndicator('createdAt')}
                                        </Button>
                                    </TableHead>
                                )}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredAndSortedProjects.length > 0 ? filteredAndSortedProjects.map(p => {
                                const completionPercentage = computeProjectCompletion(p);

                                return (
                                    <TableRow key={p.id} onClick={() => router.push(`/reports/projects/${p.id}`)} className="border-b border-gray-100/80 group transition-colors cursor-pointer hover:bg-[#f8fbf9]">
                                        <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">{p.name}</TableCell>
                                        {columnVisibility.client && <TableCell className="py-3 text-xs font-semibold text-gray-700">{p.clientName}</TableCell>}
                                        {columnVisibility.category && (
                                            <TableCell className="py-3">
                                                <Badge variant="outline" className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e] border-emerald-200/80 rounded-full px-2.5 py-0.5">
                                                    {p.category}
                                                </Badge>
                                            </TableCell>
                                        )}
                                        {columnVisibility.progress && (
                                            <TableCell className="py-3">
                                                <div className="flex items-center gap-2">
                                                    <Progress value={completionPercentage} className="h-2 w-24" />
                                                    <span className="text-xs font-bold text-gray-700">{completionPercentage.toFixed(0)}%</span>
                                                </div>
                                            </TableCell>
                                        )}
                                        {columnVisibility.createdAt && (
                                            <TableCell className="py-3 pr-5 text-xs text-gray-500 font-medium">
                                                {p.createdAt ? format(new Date(p.createdAt), 'MMM dd, yyyy') : 'N/A'}
                                            </TableCell>
                                        )}
                                    </TableRow>
                                );
                            }) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center py-10">
                                        <div className="flex flex-col items-center justify-center space-y-2">
                                            <FolderKanban className="h-6 w-6 text-gray-300" />
                                            <p className="text-xs font-bold text-gray-700">No projects found</p>
                                            <p className="text-[11px] text-gray-400">
                                                {searchTerm ? 'No projects match your search criteria.' : 'No projects available.'}
                                            </p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                  </div>
                </CardContent>
            </Card>
        </div>
    );
}
