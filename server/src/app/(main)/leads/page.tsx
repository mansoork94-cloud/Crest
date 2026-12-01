'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SalesCompany } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  UserCheck,
  Search,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Layers,
  Calendar,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button, buttonVariants } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { format } from 'date-fns';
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

export default function LeadsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  type SortableKey = keyof SalesCompany;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' }>({
    key: 'createdAt',
    direction: 'descending',
  });

  const salesCompaniesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'salesCompanies') : null),
    [firestore]
  );
  const { data: leads, isLoading: isLeadsLoading } = useCollection<SalesCompany>(salesCompaniesCollection);

  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? (
      <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" />
    ) : (
      <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />
    );
  };

  const filteredLeads = useMemo(() => {
    if (!leads) return [];
    let filtered = [...leads];

    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (lead) =>
          (lead.clientName || '').toLowerCase().includes(lower) ||
          (lead.name || '').toLowerCase().includes(lower) ||
          (lead.primaryContactDesignation || '').toLowerCase().includes(lower) ||
          (lead.sector || '').toLowerCase().includes(lower) ||
          (lead.email || '').toLowerCase().includes(lower) ||
          (lead.primaryContactEmail || '').toLowerCase().includes(lower)
      );
    }

    return filtered.sort((a, b) => {
      const aValue = String(a[sortConfig.key] || '').toLowerCase();
      const bValue = String(b[sortConfig.key] || '').toLowerCase();
      if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
      return 0;
    });
  }, [leads, searchTerm, sortConfig]);

  const uniqueCompaniesCount = useMemo(() => {
    if (!leads) return 0;
    return new Set(leads.map((l) => l.name).filter(Boolean)).size;
  }, [leads]);

  const uniqueSectorsCount = useMemo(() => {
    if (!leads) return 0;
    return new Set(leads.map((l) => l.sector).filter(Boolean)).size;
  }, [leads]);

  const directContactsCount = useMemo(() => {
    if (!leads) return 0;
    return leads.filter((l) => l.primaryContactEmail || l.primaryContactPhone).length;
  }, [leads]);

  const handleSelectAll = (list: SalesCompany[]) => (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedIds(list.map((l) => l.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)));
  };

  const handleBatchDelete = async () => {
    if (!firestore || selectedIds.length === 0) return;
    const batch = writeBatch(firestore);
    selectedIds.forEach((id) => {
      batch.delete(doc(firestore, 'salesCompanies', id));
    });

    try {
      await batch.commit();
      toast({ title: 'Success', description: `${selectedIds.length} lead(s) deleted.` });
      setSelectedIds([]);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
    setShowBatchDeleteConfirm(false);
  };

  const isLoading = isAuthLoading || isLeadsLoading;

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const renderLeadsTable = (list: SalesCompany[]) => {
    const colSpan = canManage ? 7 : 6;
    const allSelected = list.length > 0 && list.every((l) => selectedIds.includes(l.id));
    const isIndeterminate = list.some((l) => selectedIds.includes(l.id)) && !allSelected;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManage && (
                <TableHead className="w-[46px] py-2.5 pl-5 h-9">
                  <Checkbox
                    checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll(list)}
                  />
                </TableHead>
              )}
              <TableHead className={canManage ? 'py-2.5 h-9' : 'py-2.5 pl-5 h-9'}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('clientName')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Lead Client Name
                  {getSortIndicator('clientName')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('name')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Company
                  {getSortIndicator('name')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Designation
              </TableHead>
              <TableHead className="py-2.5 hidden md:table-cell h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('sector')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Sector
                  {getSortIndicator('sector')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Contact Information
              </TableHead>
              <TableHead className="py-2.5 pr-5 text-right h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('createdAt')}
                  className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Registered
                  {getSortIndicator('createdAt')}
                </Button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length > 0 ? (
              list.map((lead) => {
                const initial = (lead.clientName || lead.name || 'L').charAt(0).toUpperCase();
                return (
                  <TableRow
                    key={lead.id}
                    data-state={selectedIds.includes(lead.id) ? 'selected' : ''}
                    onClick={() => router.push(`/sales-companies/${lead.id}/edit`)}
                    className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                  >
                    {canManage && (
                      <TableCell className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.includes(lead.id)}
                          onCheckedChange={(v) => handleSelect(lead.id, !!v)}
                        />
                      </TableCell>
                    )}
                    <TableCell className={canManage ? 'py-3' : 'py-3 pl-5'}>
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                          {initial}
                        </div>
                        <div>
                          <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                            {lead.clientName}
                          </span>
                          {lead.sector && (
                            <span className="text-[10px] text-gray-400 md:hidden block">{lead.sector}</span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 text-xs font-semibold text-gray-800">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                        <span>{lead.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 hidden md:table-cell text-xs text-gray-600 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                        <span>{lead.primaryContactDesignation || 'Stakeholder'}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 hidden md:table-cell">
                      <Badge
                        variant="outline"
                        className="text-[10px] font-semibold bg-emerald-50/80 text-emerald-800 border border-emerald-200/60 px-2.5 py-0.5 rounded-full"
                      >
                        {lead.sector || 'Uncategorized'}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-3 hidden lg:table-cell">
                      <div className="flex flex-col gap-0.5">
                        {(lead.primaryContactEmail || lead.email) && (
                          <div className="flex items-center gap-1.5 text-xs text-gray-600">
                            <Mail className="h-3 w-3 text-gray-400 shrink-0" />
                            <span className="truncate max-w-[200px]">{lead.primaryContactEmail || lead.email}</span>
                          </div>
                        )}
                        {(lead.primaryContactPhone || lead.phone) && (
                          <div className="flex items-center gap-1.5 text-xs text-gray-500">
                            <Phone className="h-3 w-3 text-gray-400 shrink-0" />
                            <span>{lead.primaryContactPhone || lead.phone}</span>
                          </div>
                        )}
                        {!lead.primaryContactEmail && !lead.email && !lead.primaryContactPhone && !lead.phone && (
                          <span className="text-xs italic text-gray-400">No contact info</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3 pr-5 text-right text-xs text-gray-500 font-medium">
                      {lead.createdAt ? format(new Date(lead.createdAt), 'MMM dd, yyyy') : 'N/A'}
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <UserCheck className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No leads found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm
                          ? 'No leads match your search criteria.'
                          : 'Get started by registering your first sales lead.'}
                      </p>
                    </div>
                    {!searchTerm && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/sales-companies/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Add Lead
                        </Link>
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Leads Directory</h1>
            <Badge
              variant="outline"
              className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80"
            >
              {leads?.length || 0} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage individual prospects, organizations, and primary stakeholders in the sales cycle.
          </p>
        </div>

        <Button
          asChild
          className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
        >
          <Link href="/sales-companies/new">
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add Lead
          </Link>
        </Button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Leads</p>
              <p className="text-xl font-bold text-gray-900">{leads?.length || 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <UserCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Organizations</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{uniqueCompaniesCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <Building2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Direct Contacts</p>
              <p className="text-xl font-bold text-cyan-700">{directContactsCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <Phone className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Sectors</p>
              <p className="text-xl font-bold text-indigo-700">{uniqueSectorsCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <Layers className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage && selectedIds.length > 0 && (
        <div className="flex items-center justify-between bg-[#edf6f0]/80 px-4 py-2.5 rounded-xl border border-emerald-200 animate-in fade-in slide-in-from-top-1">
          <span className="text-xs font-bold text-[#2e5b3e]">{selectedIds.length} lead(s) selected</span>
          <Button variant="destructive" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setShowBatchDeleteConfirm(true)}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="all" onValueChange={() => setSelectedIds([])}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto">
                <TabsTrigger
                  value="all"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  All Leads
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {filteredLeads.length}
                  </Badge>
                </TabsTrigger>
                {(['Education', 'Hospitality', 'Government', 'Residential'] as const).map((sector) => {
                  const count = filteredLeads.filter((l) => l.sector === sector).length;
                  return (
                    <TabsTrigger
                      key={sector}
                      value={sector}
                      className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5 transition-all"
                    >
                      {sector}
                      <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                        {count}
                      </Badge>
                    </TabsTrigger>
                  );
                })}
              </TabsList>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                <Input
                  placeholder="Search lead, company, sector..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="all" className="m-0">
              {renderLeadsTable(filteredLeads)}
            </TabsContent>
            {(['Education', 'Hospitality', 'Government', 'Residential'] as const).map((sector) => (
              <TabsContent key={sector} value={sector} className="m-0">
                {renderLeadsTable(filteredLeads.filter((l) => l.sector === sector))}
              </TabsContent>
            ))}
          </CardContent>
        </Tabs>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {selectedIds.length} lead record(s). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: 'destructive' })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
