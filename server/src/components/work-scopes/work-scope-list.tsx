'use client';

import * as React from 'react';
import type { Project, WorkScope } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, ChevronDown, ChevronRight, ArrowUp, ArrowDown, CheckCircle2, Pencil } from 'lucide-react';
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
import { format } from 'date-fns';
import { useAuth } from '@/firebase';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '../ui/checkbox';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';

interface WorkScopeListProps {
  project: Project;
  onDeleteWorkScopes: (workScopeIds: string[]) => void;
  onEditWorkScope?: (workScope: WorkScope) => void;
  canManage: boolean;
}

export default function WorkScopeList({ project, onDeleteWorkScopes, onEditWorkScope, canManage }: WorkScopeListProps) {
  const [selectedWorkScopeIds, setSelectedWorkScopeIds] = useState<string[]>([]);
  const [expandedScopeIds, setExpandedScopeIds] = useState<string[]>([]);
  const { profile } = useAuth();
  const router = useRouter();

  const isClient = profile?.role === 'client';

  type SortableKey = 'name' | 'tasks' | 'progress';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>(null);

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
            aValue = Array.isArray(a?.tasks) ? a.tasks.length : 0;
            bValue = Array.isArray(b?.tasks) ? b.tasks.length : 0;
            break;
          case 'progress':
            const tasksA = Array.isArray(a?.tasks) ? a.tasks : [];
            const totalQuantityA = tasksA.reduce((acc, task) => acc + (task.quantity || 0), 0);
            const totalQuantityDoneA = tasksA.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
            aValue = totalQuantityA > 0 ? (totalQuantityDoneA / totalQuantityA) * 100 : 0;
            
            const tasksB = Array.isArray(b?.tasks) ? b.tasks : [];
            const totalQuantityB = tasksB.reduce((acc, task) => acc + (task.quantity || 0), 0);
            const totalQuantityDoneB = tasksB.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
            bValue = totalQuantityB > 0 ? (totalQuantityDoneB / totalQuantityB) * 100 : 0;
            break;
          default:
            aValue = a[sortConfig.key as keyof typeof a];
            bValue = b[sortConfig.key as keyof typeof b];
        }

        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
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
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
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
  
  const numSelected = selectedWorkScopeIds.length;
  const allSelected = sortedWorkScopes.length > 0 && numSelected === sortedWorkScopes.length;
  const isIndeterminate = numSelected > 0 && numSelected < sortedWorkScopes.length;

  if (!project.workScopes || project.workScopes.length === 0) {
    return (
      <div className="text-center py-10 border border-dashed rounded-xl bg-white">
        <p className="text-xs text-gray-500 font-medium">No work scopes have been created for this project yet.</p>
      </div>
    );
  }
  
  const colSpan = (canManage ? 7 : 6) + (canManage && onEditWorkScope ? 1 : 0);

  return (
    <>
      {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between bg-emerald-50 p-2.5 rounded-xl border border-emerald-200/80 mb-3">
          <span className="text-xs font-bold text-[#2e5b3e] pl-2">{numSelected} work scope{numSelected > 1 ? 's' : ''} selected</span>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" className="h-7.5 rounded-lg text-xs font-semibold">
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete Selected
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete the {numSelected} selected work scopes and all their tasks. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-lg">Cancel</AlertDialogCancel>
                <AlertDialogAction 
                  onClick={() => {
                    onDeleteWorkScopes(selectedWorkScopeIds);
                    setSelectedWorkScopeIds([]);
                  }}
                  className="rounded-lg"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                <TableRow className="h-9 hover:bg-transparent border-none">
                  {canManage && (
                    <TableHead className="w-[40px] pl-5 py-2 h-9">
                      <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all work scopes"
                        className="border-emerald-600/70 data-[state=checked]:bg-[#52ab76]"
                      />
                    </TableHead>
                  )}
                  <TableHead className="w-[36px] px-1 py-2 h-9"></TableHead>
                  <TableHead className="w-[50px] px-2 py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">No.</TableHead>
                  <TableHead className="px-3 py-2 h-9">
                    <Button variant="ghost" size="sm" onClick={() => requestSort('name')} className="-ml-2 h-7 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider px-2">
                      Name {getSortIndicator('name')}
                    </Button>
                  </TableHead>
                  <TableHead className="px-3 py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Description</TableHead>
                  <TableHead className="px-3 py-2 text-center w-[90px] h-9">
                    <Button variant="ghost" size="sm" onClick={() => requestSort('tasks')} className="-ml-2 h-7 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider px-2">
                      Tasks {getSortIndicator('tasks')}
                    </Button>
                  </TableHead>
                  <TableHead className="w-[160px] px-3 py-2 h-9">
                    <Button variant="ghost" size="sm" onClick={() => requestSort('progress')} className="-ml-2 h-7 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider px-2">
                      Progress {getSortIndicator('progress')}
                    </Button>
                  </TableHead>
                  {canManage && onEditWorkScope && (
                    <TableHead className="w-[64px] pr-4 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                      Actions
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedWorkScopes.map((ws, index) => {
                  const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
                  const totalTasks = tasks.length;
                  const totalQuantity = tasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                  const totalQuantityDone = tasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                  const completionPercentage = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : (tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0);
                  const isExpanded = ws.id ? expandedScopeIds.includes(ws.id) : false;
                  const scopeKey = ws.id || `ws-${index}`;

                  return (
                    <React.Fragment key={scopeKey}>
                      <TableRow 
                        data-state={ws.id && selectedWorkScopeIds.includes(ws.id) ? "selected" : ""}
                        onClick={() => {
                          if (isClient || !ws.id) return;
                          if (canManage && onEditWorkScope) {
                            onEditWorkScope(ws);
                            return;
                          }
                          const pId = (project as any).parentProjectId || project.id;
                          const nested = (project as any).parentProjectId ? `/sites/${project.id}` : '';
                          router.push(`/projects/${pId}${nested}/work-scopes/${ws.id}`)
                        }}
                        className={cn("h-10 transition-colors hover:bg-[#f8fbf9] border-b border-gray-100/80 group", !isClient && "cursor-pointer")}
                      >
                        {canManage && (
                          <TableCell className="pl-5 py-2" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={ws.id ? selectedWorkScopeIds.includes(ws.id) : false}
                              onCheckedChange={(checked) => ws.id && handleSelect(ws.id, !!checked)}
                              aria-label={`Select work scope "${ws.name}"`}
                              className="border-emerald-600/70 data-[state=checked]:bg-[#52ab76]"
                            />
                          </TableCell>
                        )}
                        <TableCell className="px-1 py-2" onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50" onClick={() => ws.id && toggleExpand(ws.id)} disabled={tasks.length === 0}>
                            {tasks.length > 0 ? (isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />) : null}
                          </Button>
                        </TableCell>
                        <TableCell className="px-2 py-2 text-xs font-semibold text-gray-500">{index + 1}</TableCell>
                        <TableCell className="px-3 py-2 text-xs font-bold text-gray-900 group-hover:text-[#52ab76] transition-colors">
                          {ws.name}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-xs text-gray-500 max-w-[280px] truncate">
                          {ws.description || <span className="italic opacity-50 text-gray-400">No description provided</span>}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-xs font-bold text-gray-900 text-center">{totalTasks} items</TableCell>
                        <TableCell className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Progress value={completionPercentage} className="h-2 w-full bg-gray-100 [&>div]:bg-[#52ab76] rounded-full" />
                            <span className="text-[11px] font-extrabold text-[#2e5b3e] bg-[#edf6f0] px-2 py-0.5 rounded-md min-w-[36px] text-center shrink-0">
                              {completionPercentage.toFixed(0)}%
                            </span>
                          </div>
                        </TableCell>
                        {canManage && onEditWorkScope && (
                          <TableCell className="pr-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => onEditWorkScope(ws)}
                              className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#1d442d] hover:bg-emerald-50 opacity-80 group-hover:opacity-100"
                              title="Edit Work Scope"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                      {isExpanded && tasks.length > 0 && (
                         <TableRow>
                           <TableCell colSpan={colSpan} className="p-0">
                             <div className="p-3.5 bg-[#f9fbf9] border-y border-emerald-100/80">
                               <h4 className="font-bold text-[11px] uppercase tracking-wider text-[#2e5b3e] mb-3 ml-2">Deliverables Breakdown: {ws.name}</h4>
                                <Table className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                                  <TableHeader className="bg-[#edf6f0]/70">
                                    <TableRow className="h-8">
                                      <TableHead className="text-[#2e5b3e] text-[10px] font-bold uppercase tracking-wider">Task Deliverable</TableHead>
                                      <TableHead className="text-center text-[#2e5b3e] text-[10px] font-bold uppercase tracking-wider">Done / Target</TableHead>
                                      <TableHead className="text-[#2e5b3e] text-[10px] font-bold uppercase tracking-wider">Due Date</TableHead>
                                      <TableHead className="text-[#2e5b3e] text-[10px] font-bold uppercase tracking-wider">Status</TableHead>
                                      <TableHead className="text-[#2e5b3e] text-[10px] font-bold uppercase tracking-wider">Progress</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {tasks.map((task, taskIdx) => {
                                      const taskProgress = (task.quantity ?? 0) > 0 ? ((task.quantityDone ?? 0) / task.quantity!) * 100 : (task.status === 'Done' ? 100 : 0);
                                      const taskKey = task.id || `task-${scopeKey}-${taskIdx}`;
                                      return (
                                          <TableRow 
                                            key={taskKey} 
                                            onClick={(e) => { 
                                              e.stopPropagation(); 
                                              if (isClient) return;
                                              const pId = (project as any).parentProjectId || project.id;
                                              const nested = (project as any).parentProjectId ? `/sites/${project.id}` : '';
                                              router.push(`/projects/${pId}${nested}/work-scopes/${ws.id}/tasks/${task.id}`)
                                            }}
                                            className={cn(!isClient && "cursor-pointer hover:bg-[#edf6f0]/40 transition-colors border-b border-gray-100")}
                                          >
                                              <TableCell className="font-bold text-xs text-gray-900">{task.name}</TableCell>
                                              <TableCell className="text-center text-xs">
                                                  <span className="font-extrabold text-[#52ab76]">{task.quantityDone || 0}</span>
                                                  <span className="mx-1 text-gray-400">/</span>
                                                  <span className="font-semibold text-gray-600">{task.quantity ?? '---'}</span>
                                              </TableCell>
                                              <TableCell className="text-xs text-gray-500 font-medium">{task.dueDate ? format(new Date(task.dueDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                              <TableCell>
                                                  <Badge 
                                                    variant="outline" 
                                                    className={cn(
                                                      "h-5 text-[9px] uppercase font-bold px-2 rounded-full border",
                                                      task.status === 'Done' ? "bg-emerald-50 text-[#2e5b3e] border-emerald-200/80" : "bg-gray-100 text-gray-600 border-gray-200"
                                                    )}
                                                  >
                                                      {task.status}
                                                  </Badge>
                                              </TableCell>
                                              <TableCell>
                                                <div className="flex items-center gap-2">
                                                  <Progress value={taskProgress} className="h-1.5 w-16 bg-gray-100 [&>div]:bg-[#52ab76] rounded-full" />
                                                  <span className="text-[10px] font-bold text-[#2e5b3e] bg-[#edf6f0] px-1.5 py-0.5 rounded text-right min-w-[32px]">
                                                    {taskProgress.toFixed(0)}%
                                                  </span>
                                                </div>
                                              </TableCell>
                                          </TableRow>
                                      )
                                    })}
                                  </TableBody>
                                </Table>
                             </div>
                           </TableCell>
                         </TableRow>
                      )}
                    </React.Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
