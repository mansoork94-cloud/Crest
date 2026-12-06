'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { apiAddDoc } from '@/lib/api-mutations';
import type {
  Project,
  TaskPriority,
  WorkScope,
  WorkScopeTemplate,
  TaskTemplate,
} from '@/lib/types';
import {
  Layers,
  X,
  Plus,
  Trash2,
  Search,
  ChevronsUpDown,
  Check,
  Loader2,
  CheckSquare,
  Clock,
  Package,
  Calendar,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High'];

interface DraftTask {
  key: string;
  name: string;
  priority: TaskPriority;
  quantity: string;
  minutesPerQty: string;
  dueDate: string;
  notes: string;
}

interface AddWorkScopeDialogProps {
  project: Project;
  siteId?: string;
  siteName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getSafeWorkScopes(wsData: any): WorkScope[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function createEmptyTask(): DraftTask {
  return {
    key: `dt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    priority: 'Medium',
    quantity: '1',
    minutesPerQty: '0',
    dueDate: '',
    notes: '',
  };
}

export function AddWorkScopeDialog({
  project,
  siteId,
  siteName,
  open,
  onOpenChange,
}: AddWorkScopeDialogProps) {
  const { updateProject } = useProjects();
  const firestore = useFirestore();
  const { toast } = useToast();

  const scopeTemplatesCol = useMemoFirebase(
    () => (firestore ? collection(firestore, 'workScopeTemplates') : null),
    [firestore]
  );
  const { data: scopeTemplates } = useCollection<WorkScopeTemplate>(scopeTemplatesCol);

  const taskTemplatesCol = useMemoFirebase(
    () => (firestore ? collection(firestore, 'taskTemplates') : null),
    [firestore]
  );
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCol);

  const [scopeName, setScopeName] = useState('');
  const [description, setDescription] = useState('');
  const [tasks, setTasks] = useState<DraftTask[]>([createEmptyTask()]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline searchable dropdown for Work Scope templates
  const [scopeDropdownOpen, setScopeDropdownOpen] = useState(false);
  const [scopeSearch, setScopeSearch] = useState('');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const scopeDropdownRef = useRef<HTMLDivElement>(null);

  // Inline searchable dropdown per task row
  const [openTaskDropdownKey, setOpenTaskDropdownKey] = useState<string | null>(null);
  const [taskSearch, setTaskSearch] = useState('');

  useEffect(() => {
    if (open) {
      setScopeName('');
      setDescription('');
      setTasks([createEmptyTask()]);
      setScopeDropdownOpen(false);
      setScopeSearch('');
      setOpenTaskDropdownKey(null);
      setTaskSearch('');
    }
  }, [open]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (scopeDropdownRef.current && !scopeDropdownRef.current.contains(e.target as Node)) {
        setScopeDropdownOpen(false);
      }
    };
    if (scopeDropdownOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [scopeDropdownOpen]);

  const filteredScopeTemplates = useMemo(() => {
    const list = scopeTemplates || [];
    const q = scopeSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((t) => (t.name || '').toLowerCase().includes(q));
  }, [scopeTemplates, scopeSearch]);

  const matchingTaskTemplates = useMemo(() => {
    const list = taskTemplates || [];
    const selectedScopeLower = scopeName.trim().toLowerCase();
    const q = taskSearch.trim().toLowerCase();
    const scoped = selectedScopeLower
      ? list.filter(
          (t) =>
            !t.workScopeTemplateName ||
            t.workScopeTemplateName.toLowerCase() === selectedScopeLower
        )
      : list;
    const base = scoped.length > 0 ? scoped : list;
    if (!q) return base;
    return base.filter((t) => (t.name || '').toLowerCase().includes(q));
  }, [taskTemplates, scopeName, taskSearch]);

  const handleSaveNewScopeTemplate = async () => {
    const trimmed = (scopeSearch || scopeName).trim();
    if (!trimmed) return;
    setIsSavingTemplate(true);
    try {
      await apiAddDoc('workScopeTemplates', {
        name: trimmed,
        description: '',
        createdAt: new Date().toISOString(),
      });
      toast({ title: 'Template Saved', description: `"${trimmed}" added to scope templates.` });
    } catch {
      // Still allow using the custom name even if template save fails
    } finally {
      setScopeName(trimmed);
      setScopeDropdownOpen(false);
      setScopeSearch('');
      setIsSavingTemplate(false);
    }
  };

  const updateTaskRow = (key: string, patch: Partial<DraftTask>) => {
    setTasks((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  };

  const removeTaskRow = (key: string) => {
    setTasks((prev) => (prev.length > 1 ? prev.filter((t) => t.key !== key) : prev));
  };

  const addTaskRow = () => {
    setTasks((prev) => [...prev, createEmptyTask()]);
  };

  const handleSubmit = async () => {
    const trimmedScope = scopeName.trim();
    if (!trimmedScope) {
      toast({
        variant: 'destructive',
        title: 'Scope Name Required',
        description: 'Please enter or select a work scope name.',
      });
      return;
    }

    const validTasks = tasks
      .filter((t) => t.name.trim().length > 0)
      .map((t) => ({
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        name: t.name.trim(),
        priority: t.priority,
        status: 'To-do' as const,
        quantity: Math.max(0, Number(t.quantity) || 0),
        quantityDone: 0,
        minutesPerQty: Math.max(0, Number(t.minutesPerQty) || 0),
        dueDate: t.dueDate || '',
        notes: t.notes || '',
        updatedAt: new Date().toISOString(),
      }));

    const newWorkScope: WorkScope = {
      id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      name: trimmedScope,
      description: description.trim(),
      tasks: validTasks,
    };

    setIsSubmitting(true);
    try {
      if (siteId && project.allowMultipleSites) {
        const updatedSites = (project.projectSites || []).map((site) => {
          if (site.id !== siteId) return site;
          const existingSiteScopes = getSafeWorkScopes(site.workScopes);
          return {
            ...site,
            workScopes: [...existingSiteScopes, newWorkScope],
          };
        });
        await updateProject({
          ...project,
          projectSites: updatedSites,
          updatedAt: new Date().toISOString(),
        });
      } else {
        const existingScopes = getSafeWorkScopes(project.workScopes);
        await updateProject({
          ...project,
          workScopes: [...existingScopes, newWorkScope],
          updatedAt: new Date().toISOString(),
        });
      }

      toast({
        title: 'Work Scope Added',
        description: `"${trimmedScope}" added with ${validTasks.length} task(s).`,
      });
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save work scope.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] p-0 overflow-hidden rounded-3xl border-0 shadow-2xl bg-white [&>button]:hidden">
        {/* Forest-Green Gradient Header */}
        <div className="bg-gradient-to-r from-[#1d402b] via-[#2b583d] to-[#4b8562] px-6 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Layers className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-extrabold text-white tracking-tight">
                Add Work Scope
              </DialogTitle>
              <p className="text-xs text-emerald-100/90 truncate">
                {siteName ? `${project.name} • ${siteName}` : project.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Work Scope Name with Inline Searchable Template Dropdown */}
          <div className="space-y-1.5" ref={scopeDropdownRef}>
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Work Scope Name *
            </label>
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Layers className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={scopeName}
                  onChange={(e) => {
                    setScopeName(e.target.value);
                    setScopeSearch(e.target.value);
                    setScopeDropdownOpen(true);
                  }}
                  onFocus={() => setScopeDropdownOpen(true)}
                  placeholder="Type or select a work scope (e.g. CCTV Cabling, Access Control)..."
                  className="h-10 pl-9 pr-9 rounded-xl border-emerald-200/80 focus-visible:ring-[#2e5b3e] text-sm"
                />
                <button
                  type="button"
                  onClick={() => setScopeDropdownOpen((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <ChevronsUpDown className="h-4 w-4" />
                </button>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingTemplate || !scopeName.trim()}
                onClick={handleSaveNewScopeTemplate}
                title="Save as reusable template"
                className="h-10 px-3 rounded-xl border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 text-xs font-bold shrink-0"
              >
                {isSavingTemplate ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5 mr-1" />}
                Save Template
              </Button>
            </div>

            {scopeDropdownOpen && (
              <div className="mt-1 rounded-xl border border-emerald-200/80 bg-white shadow-lg overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/70">
                  <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={scopeSearch}
                    onChange={(e) => setScopeSearch(e.target.value)}
                    placeholder="Filter scope templates..."
                    className="w-full text-xs bg-transparent outline-none text-slate-700 placeholder:text-slate-400"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto p-1">
                  {filteredScopeTemplates.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500 text-center">
                      No matching template — press Enter or type directly above to use &ldquo;{scopeSearch || scopeName}&rdquo;.
                    </div>
                  ) : (
                    filteredScopeTemplates.map((tpl) => {
                      const active = scopeName.toLowerCase() === (tpl.name || '').toLowerCase();
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            setScopeName(tpl.name);
                            if (tpl.description && !description) setDescription(tpl.description);
                            setScopeDropdownOpen(false);
                            setScopeSearch('');
                          }}
                          className={cn(
                            'w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-semibold transition-colors',
                            active ? 'bg-emerald-50 text-[#1d402b]' : 'text-slate-700 hover:bg-slate-50'
                          )}
                        >
                          <span>{tpl.name}</span>
                          {active && <Check className="h-3.5 w-3.5 text-[#2e5b3e]" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Scope Description / Notes
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional scope notes, area details, or deliverables..."
              rows={2}
              className="rounded-xl border-slate-200 text-xs resize-none"
            />
          </div>

          {/* Tasks Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5 text-[#2e5b3e]" />
                Initial Tasks ({tasks.filter((t) => t.name.trim()).length})
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addTaskRow}
                className="h-7 px-2.5 rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 text-[11px] font-bold"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add Task
              </Button>
            </div>

            <div className="space-y-2.5">
              {tasks.map((task, idx) => {
                const isTaskMenuOpen = openTaskDropdownKey === task.key;
                return (
                  <div
                    key={task.key}
                    className="rounded-2xl border border-slate-200/80 bg-[#fafcfb] p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="h-6 w-6 rounded-lg bg-emerald-100 text-[#1d402b] text-[11px] font-extrabold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="relative flex-1">
                        <Input
                          value={task.name}
                          onChange={(e) => {
                            updateTaskRow(task.key, { name: e.target.value });
                            setTaskSearch(e.target.value);
                          }}
                          onFocus={() => {
                            setOpenTaskDropdownKey(task.key);
                            setTaskSearch(task.name);
                          }}
                          placeholder="Task name (type or pick template)..."
                          className="h-9 rounded-xl bg-white text-xs font-semibold pr-8"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setOpenTaskDropdownKey(isTaskMenuOpen ? null : task.key)
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          <ChevronsUpDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {tasks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeTaskRow(task.key)}
                          className="h-8 w-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors shrink-0"
                          title="Remove task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isTaskMenuOpen && matchingTaskTemplates.length > 0 && (
                      <div className="rounded-xl border border-emerald-200/70 bg-white shadow-sm max-h-32 overflow-y-auto p-1">
                        {matchingTaskTemplates.slice(0, 12).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              updateTaskRow(task.key, {
                                name: tpl.name,
                                minutesPerQty: String(tpl.defaultMinutesPerQty || 0),
                              });
                              setOpenTaskDropdownKey(null);
                              setTaskSearch('');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-emerald-50 text-slate-700"
                          >
                            <span className="font-medium truncate">{tpl.name}</span>
                            {tpl.defaultMinutesPerQty ? (
                              <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-2">
                                {tpl.defaultMinutesPerQty}m/qty
                              </span>
                            ) : null}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {/* Priority Pills */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500">Priority</span>
                        <div className="flex items-center gap-1">
                          {PRIORITIES.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => updateTaskRow(task.key, { priority: p })}
                              className={cn(
                                'flex-1 py-1 rounded-lg text-[10px] font-bold border transition-colors',
                                task.priority === p
                                  ? p === 'High'
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : p === 'Medium'
                                      ? 'bg-[#2e5b3e] text-white border-[#2e5b3e]'
                                      : 'bg-slate-600 text-white border-slate-600'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              )}
                            >
                              {p[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Quantity */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                          <Package className="h-2.5 w-2.5" /> Qty
                        </span>
                        <Input
                          type="number"
                          min={0}
                          value={task.quantity}
                          onChange={(e) => updateTaskRow(task.key, { quantity: e.target.value })}
                          className="h-8 rounded-lg bg-white text-xs"
                        />
                      </div>

                      {/* Mins / Qty */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                          <Clock className="h-2.5 w-2.5" /> Min/Qty
                        </span>
                        <Input
                          type="number"
                          min={0}
                          value={task.minutesPerQty}
                          onChange={(e) => updateTaskRow(task.key, { minutesPerQty: e.target.value })}
                          className="h-8 rounded-lg bg-white text-xs"
                        />
                      </div>

                      {/* Due Date */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                          <Calendar className="h-2.5 w-2.5" /> Due Date
                        </span>
                        <Input
                          type="date"
                          value={task.dueDate}
                          onChange={(e) => updateTaskRow(task.key, { dueDate: e.target.value })}
                          className="h-8 rounded-lg bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="h-10 px-6 rounded-xl font-bold text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || !scopeName.trim()}
            className="h-10 px-6 rounded-xl font-bold text-xs bg-[#2e5b3e] hover:bg-[#1f422c] text-white shadow-sm"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Plus className="h-4 w-4 mr-1.5" />
            )}
            Create Work Scope
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
