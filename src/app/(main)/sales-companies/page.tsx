'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SalesCompany } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, Search, Trash2, Building2, Mail, Phone, Layers, ArrowUp, ArrowDown, UserCheck } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

export default function SalesCompaniesPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  type SortableKey = keyof SalesCompany;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' }>({
    key: 'createdAt',
    direction: 'descending',
  });

  const companiesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'salesCompanies') : null),
    [firestore]
  );
  const { data: companies, isLoading } = useCollection<SalesCompany>(companiesCollection);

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

  const filteredCompanies = useMemo(() => {
    if (!companies) return [];
    let filtered = [...companies];
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(lower) ||
          (c.clientName || '').toLowerCase().includes(lower) ||
          (c.email || '').toLowerCase().includes(lower) ||
          (c.sector || '').toLowerCase().includes(lower) ||
          (c.notes || '').toLowerCase().includes(lower)
      );
    }
    return filtered.sort((a, b) => {
      const aValue = String(a[sortConfig.key] || '').toLowerCase();
      const bValue = String(b[sortConfig.key] || '').toLowerCase();
      if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
      return 0;
    });
  }, [companies, searchTerm, sortConfig]);

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)));
  };

  const handleSelectAll = (list: SalesCompany[]) => (checked: boolean | 'indeterminate') => {
    setSelectedIds(checked === true ? list.map((c) => c.id) : []);
  };

  const handleBatchDelete = async () => {
    if (!firestore || selectedIds.length === 0 || !companiesCollection) return;
    const batch = writeBatch(firestore);
    selectedIds.forEach((id) => batch.delete(doc(companiesCollection, id)));
    try {
      await batch.commit();
      toast({ title: 'Success', description: `${selectedIds.length} company records deleted.` });
      setSelectedIds([]);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
    setShowBatchDeleteConfirm(false);
  };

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

  const uniqueOrgs = new Set((companies || []).map((c) => c.name).filter(Boolean)).size;
  const uniqueSectors = new Set((companies || []).map((c) => c.sector).filter(Boolean)).size;
  const withContact = (companies || []).filter((c) => c.email || c.phone || c.primaryContactEmail || c.primaryContactPhone).length;

  const renderTable = (list: SalesCompany[]) => {
    const colSpan = canManage ? 6 : 5;
    const allSelected = list.length > 0 && list.every((c) => selectedIds.includes(c.id));
    const isIndeterminate = list.some((c) => selectedIds.includes(c.id)) && !allSelected;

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
                  onClick={() => requestSort('name')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Company Name
                  {getSortIndicator('name')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('clientName')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Lead Contact
                  {getSortIndicator('clientName')}
                </Button>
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
              <TableHead className="py-2.5 hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Contact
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
              list.map((company) => (
                <TableRow
                  key={company.id}
                  data-state={selectedIds.includes(company.id) ? 'selected' : ''}
                  onClick={() => router.push(`/sales-companies/${company.id}/edit`)}
                  className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                >
                  {canManage && (
                    <TableCell className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(company.id)}
                        onCheckedChange={(v) => handleSelect(company.id, !!v)}
                      />
                    </TableCell>
                  )}
                  <TableCell className={canManage ? 'py-3' : 'py-3 pl-5'}>
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                        {(company.name || 'C').charAt(0).toUpperCase()}
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                        {company.name}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 text-xs font-semibold text-gray-800">
                    {company.clientName || '—'}
                  </TableCell>
                  <TableCell className="py-3 hidden md:table-cell">
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold bg-emerald-50/80 text-emerald-800 border border-emerald-200/60 px-2.5 py-0.5 rounded-full"
                    >
                      {company.sector || 'Uncategorized'}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 hidden md:table-cell text-xs text-gray-600">
                    {company.email || company.phone ? (
                      <div className="flex items-center gap-1.5">
                        {company.email ? <Mail className="h-3.5 w-3.5 text-gray-400" /> : <Phone className="h-3.5 w-3.5 text-gray-400" />}
                        <span>{company.email || company.phone}</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="py-3 pr-5 text-right text-xs text-gray-500 font-medium">
                    {company.createdAt ? format(new Date(company.createdAt), 'MMM dd, yyyy') : 'N/A'}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No sales companies found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ? 'No companies match your search criteria.' : 'Get started by adding your first sales company.'}
                      </p>
                    </div>
                    {!searchTerm && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/sales-companies/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Add Company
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
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Sales Companies</h1>
            <Badge
              variant="outline"
              className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80"
            >
              {companies?.length || 0} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">Manage leads and prospect organizations in the sales pipeline.</p>
        </div>

        <Button
          asChild
          className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
        >
          <Link href="/sales-companies/new">
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add Company
          </Link>
        </Button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Records</p>
              <p className="text-xl font-bold text-gray-900">{companies?.length || 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <Building2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Unique Companies</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{uniqueOrgs}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <UserCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">With Contact</p>
              <p className="text-xl font-bold text-cyan-700">{withContact}</p>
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
              <p className="text-xl font-bold text-indigo-700">{uniqueSectors}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <Layers className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage && selectedIds.length > 0 && (
        <div className="flex items-center justify-between bg-[#edf6f0]/80 px-4 py-2.5 rounded-xl border border-emerald-200 animate-in fade-in slide-in-from-top-1">
          <span className="text-xs font-bold text-[#2e5b3e]">{selectedIds.length} item(s) selected</span>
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
                  <Building2 className="h-3.5 w-3.5" />
                  All Companies
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {filteredCompanies.length}
                  </Badge>
                </TabsTrigger>
                {(['Education', 'Hospitality', 'Government', 'Residential'] as const).map((sector) => {
                  const count = filteredCompanies.filter((c) => c.sector === sector).length;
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
                  placeholder="Search companies, sectors, emails..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="all" className="m-0">
              {renderTable(filteredCompanies)}
            </TabsContent>
            {(['Education', 'Hospitality', 'Government', 'Residential'] as const).map((sector) => (
              <TabsContent key={sector} value={sector} className="m-0">
                {renderTable(filteredCompanies.filter((c) => c.sector === sector))}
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
              This will permanently delete {selectedIds.length} company records. This action cannot be undone.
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
