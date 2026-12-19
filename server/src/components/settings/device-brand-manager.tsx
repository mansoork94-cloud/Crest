'use client';

import { useState, useMemo, useEffect } from 'react';
import type { CameraBrand, NVRBrand, OtherDeviceBrand } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Plus,
  Edit,
  Trash2,
  Loader2,
  Search,
  Layers,
  Cpu,
  GripVertical,
  X,
  Database,
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import { collection, doc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';

type Brand = CameraBrand | NVRBrand | OtherDeviceBrand;

interface DeviceBrandManagerProps {
  title: string;
  collectionName: 'cameraBrands' | 'nvrBrands' | 'otherDeviceBrands';
  brands: Brand[];
}

const deviceOptions = ['Core Switch', 'Distribution Switch', 'Edge Switch', 'UPS', 'Rack', 'Screen', 'VMS'];
const ALL_BRANDS_KEY = '__ALL__';

function getSafeModels(models: any): string[] {
  if (Array.isArray(models)) return models.filter((m): m is string => typeof m === 'string');
  if (typeof models === 'string') {
    try {
      const parsed = JSON.parse(models);
      return Array.isArray(parsed) ? parsed.filter((m): m is string => typeof m === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

interface ModelRowItem {
  id: string;
  modelName: string;
  brand: Brand;
}

function SortableModelRow({
  item,
  index,
  canDrag,
  showBrandColumn,
  onSelectBrand,
  onEdit,
  onDelete,
}: {
  item: ModelRowItem;
  index: number;
  canDrag: boolean;
  showBrandColumn: boolean;
  onSelectBrand: (brandId: string) => void;
  onEdit: (brand: Brand, modelName: string) => void;
  onDelete: (brand: Brand, modelName: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !canDrag,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : 0,
    position: 'relative' as const,
  };

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      className={cn(
        'hover:bg-emerald-50/40 transition-colors group',
        isDragging && 'bg-emerald-50 shadow-md opacity-95'
      )}
    >
      {canDrag && (
        <TableCell className="py-2.5 pl-3 pr-1 w-14">
          <div className="flex items-center gap-1">
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="p-1 rounded-md text-gray-400 hover:text-[#1d442d] hover:bg-emerald-100/70 cursor-grab active:cursor-grabbing touch-none"
              title="Drag to reorder"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] font-bold text-gray-400 w-4 text-center">{index + 1}</span>
          </div>
        </TableCell>
      )}
      <TableCell className={cn('py-2.5 text-xs font-semibold text-gray-900', !canDrag && 'pl-4')}>
        {item.modelName}
      </TableCell>
      {showBrandColumn && (
        <TableCell className="py-2.5">
          <button
            type="button"
            onClick={() => onSelectBrand(item.brand.id)}
            className="inline-flex items-center rounded-full bg-emerald-50 hover:bg-emerald-100 text-[#2e5b3e] border border-emerald-200/70 px-2.5 py-0.5 text-[10px] font-bold transition-colors"
          >
            {item.brand.name}
          </button>
        </TableCell>
      )}
      <TableCell className="py-2.5 pr-4 text-right whitespace-nowrap">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onEdit(item.brand, item.modelName)}
          className="h-7 w-7 rounded-lg text-gray-500 hover:text-[#1d442d] hover:bg-emerald-50"
          title="Edit model"
        >
          <Edit className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onDelete(item.brand, item.modelName)}
          className="h-7 w-7 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
          title="Delete model"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default function DeviceBrandManager({ title, collectionName, brands }: DeviceBrandManagerProps) {
  const firestore = useFirestore();
  const { toast } = useToast();

  // Selection & search
  const [selectedBrandId, setSelectedBrandId] = useState<string>(ALL_BRANDS_KEY);
  const [brandSearch, setBrandSearch] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [optimisticModelsByBrand, setOptimisticModelsByBrand] = useState<Record<string, string[]>>({});
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  // Brand sub-window (Add & Edit)
  const [brandDialogOpen, setBrandDialogOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [brandNameInput, setBrandNameInput] = useState('');
  const [deviceTypeInput, setDeviceTypeInput] = useState('');
  const [brandToDelete, setBrandToDelete] = useState<Brand | null>(null);

  // Model sub-window (Add & Edit)
  const [modelDialogOpen, setModelDialogOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<{ brand: Brand; oldName: string } | null>(null);
  const [modelBrandIdInput, setModelBrandIdInput] = useState('');
  const [modelNameInput, setModelNameInput] = useState('');
  const [modelToDelete, setModelToDelete] = useState<{ brand: Brand; modelName: string } | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Reset selected brand if deleted
  useEffect(() => {
    if (selectedBrandId !== ALL_BRANDS_KEY && !brands.some((b) => b.id === selectedBrandId)) {
      setSelectedBrandId(ALL_BRANDS_KEY);
    }
  }, [brands, selectedBrandId]);

  const getBrandModels = (brand: Brand): string[] => {
    if (optimisticModelsByBrand[brand.id]) return optimisticModelsByBrand[brand.id];
    return getSafeModels((brand as any).models);
  };

  const sortedBrands = useMemo(() => {
    const list = [...brands].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
    );
    if (!brandSearch.trim()) return list;
    const q = brandSearch.trim().toLowerCase();
    return list.filter(
      (b) =>
        (b.name || '').toLowerCase().includes(q) ||
        String((b as any).deviceType || '')
          .toLowerCase()
          .includes(q)
    );
  }, [brands, brandSearch]);

  const totalModelsCount = useMemo(
    () => brands.reduce((sum, b) => sum + getBrandModels(b).length, 0),
    [brands, optimisticModelsByBrand]
  );

  const selectedBrand = useMemo(
    () => brands.find((b) => b.id === selectedBrandId) || null,
    [brands, selectedBrandId]
  );

  const canDragModels = selectedBrandId !== ALL_BRANDS_KEY && !modelSearch.trim();

  const filteredModels = useMemo<ModelRowItem[]>(() => {
    const targetBrands = selectedBrand ? [selectedBrand] : sortedBrands;
    const items: ModelRowItem[] = [];
    targetBrands.forEach((b) => {
      const models = getBrandModels(b);
      models.forEach((m, idx) => {
        items.push({
          id: `${b.id}::${m}::${idx}`,
          modelName: m,
          brand: b,
        });
      });
    });
    if (!modelSearch.trim()) return items;
    const q = modelSearch.trim().toLowerCase();
    return items.filter(
      (item) =>
        item.modelName.toLowerCase().includes(q) ||
        (item.brand.name || '').toLowerCase().includes(q)
    );
  }, [selectedBrand, sortedBrands, modelSearch, optimisticModelsByBrand]);

  // Open Brand modal
  const openAddBrand = () => {
    setEditingBrand(null);
    setBrandNameInput('');
    setDeviceTypeInput('');
    setBrandDialogOpen(true);
  };

  const openEditBrand = (brand: Brand) => {
    setEditingBrand(brand);
    setBrandNameInput(brand.name || '');
    setDeviceTypeInput(String((brand as any).deviceType || ''));
    setBrandDialogOpen(true);
  };

  const handleBrandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firestore) return;
    const trimmed = brandNameInput.trim();
    if (!trimmed) {
      toast({ variant: 'destructive', title: 'Brand Name Required', description: 'Please enter a brand name.' });
      return;
    }
    if (collectionName === 'otherDeviceBrands' && !deviceTypeInput) {
      toast({ variant: 'destructive', title: 'Device Type Required', description: 'Please select a device type.' });
      return;
    }

    const duplicate = brands.some(
      (b) => b.id !== editingBrand?.id && (b.name || '').trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Brand',
        description: `A brand named "${trimmed}" already exists.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      if (editingBrand) {
        const patch: Record<string, any> = { name: trimmed };
        if (collectionName === 'otherDeviceBrands') {
          patch.deviceType = deviceTypeInput;
        }
        await updateDoc(doc(firestore, collectionName, editingBrand.id), patch);
        toast({ title: 'Brand Updated', description: `"${trimmed}" saved.` });
      } else {
        const payload: Record<string, any> = {
          name: trimmed,
          models: [],
          createdAt: new Date().toISOString(),
        };
        if (collectionName === 'otherDeviceBrands') {
          payload.deviceType = deviceTypeInput;
        }
        const createdRef = await addDoc(collection(firestore, collectionName), payload);
        if (createdRef?.id) {
          setSelectedBrandId(createdRef.id);
        }
        toast({ title: 'Brand Added', description: `"${trimmed}" created.` });
      }
      setBrandDialogOpen(false);
      setEditingBrand(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteBrand = async () => {
    if (!firestore || !brandToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(firestore, collectionName, brandToDelete.id));
      if (selectedBrandId === brandToDelete.id) {
        setSelectedBrandId(ALL_BRANDS_KEY);
      }
      toast({ title: 'Brand Deleted', description: `"${brandToDelete.name}" removed.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setIsDeleting(false);
      setBrandToDelete(null);
    }
  };

  // Open Model modal
  const openAddModel = () => {
    setEditingModel(null);
    setModelBrandIdInput(selectedBrand ? selectedBrand.id : brands[0]?.id || '');
    setModelNameInput('');
    setModelDialogOpen(true);
  };

  const openEditModel = (brand: Brand, modelName: string) => {
    setEditingModel({ brand, oldName: modelName });
    setModelBrandIdInput(brand.id);
    setModelNameInput(modelName);
    setModelDialogOpen(true);
  };

  const handleModelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firestore) return;
    const trimmed = modelNameInput.trim();
    const targetBrand = brands.find((b) => b.id === modelBrandIdInput);
    if (!targetBrand) {
      toast({ variant: 'destructive', title: 'Brand Required', description: 'Please select a brand first.' });
      return;
    }
    if (!trimmed) {
      toast({ variant: 'destructive', title: 'Model Name Required', description: 'Please enter a model name.' });
      return;
    }

    setIsSaving(true);
    try {
      if (editingModel) {
        const { brand: oldBrand, oldName } = editingModel;
        if (oldBrand.id === targetBrand.id) {
          const current = getBrandModels(oldBrand);
          const updated = current.map((m) => (m === oldName ? trimmed : m));
          setOptimisticModelsByBrand((prev) => ({ ...prev, [oldBrand.id]: updated }));
          await updateDoc(doc(firestore, collectionName, oldBrand.id), { models: updated });
        } else {
          // Moved model to a different brand
          const oldModels = getBrandModels(oldBrand).filter((m) => m !== oldName);
          const newModels = [...getBrandModels(targetBrand), trimmed];
          setOptimisticModelsByBrand((prev) => ({
            ...prev,
            [oldBrand.id]: oldModels,
            [targetBrand.id]: newModels,
          }));
          await Promise.all([
            updateDoc(doc(firestore, collectionName, oldBrand.id), { models: oldModels }),
            updateDoc(doc(firestore, collectionName, targetBrand.id), { models: newModels }),
          ]);
        }
        toast({ title: 'Model Updated', description: `"${trimmed}" saved.` });
      } else {
        const current = getBrandModels(targetBrand);
        if (current.some((m) => m.toLowerCase() === trimmed.toLowerCase())) {
          toast({
            variant: 'destructive',
            title: 'Duplicate Model',
            description: `"${trimmed}" already exists under ${targetBrand.name}.`,
          });
          setIsSaving(false);
          return;
        }
        const updated = [...current, trimmed];
        setOptimisticModelsByBrand((prev) => ({ ...prev, [targetBrand.id]: updated }));
        await updateDoc(doc(firestore, collectionName, targetBrand.id), { models: updated });
        toast({ title: 'Model Added', description: `"${trimmed}" added to ${targetBrand.name}.` });
      }
      setModelDialogOpen(false);
      setEditingModel(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteModel = async () => {
    if (!firestore || !modelToDelete) return;
    const { brand, modelName } = modelToDelete;
    setIsDeleting(true);
    try {
      const updated = getBrandModels(brand).filter((m) => m !== modelName);
      setOptimisticModelsByBrand((prev) => ({ ...prev, [brand.id]: updated }));
      await updateDoc(doc(firestore, collectionName, brand.id), { models: updated });
      toast({ title: 'Model Deleted', description: `"${modelName}" removed.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setIsDeleting(false);
      setModelToDelete(null);
    }
  };

  const handleModelDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!firestore || !canDragModels || !selectedBrand || !over || active.id === over.id) return;

    const oldIndex = filteredModels.findIndex((item) => item.id === active.id);
    const newIndex = filteredModels.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(filteredModels, oldIndex, newIndex).map((item) => item.modelName);
    setOptimisticModelsByBrand((prev) => ({ ...prev, [selectedBrand.id]: reordered }));
    setIsSavingOrder(true);
    try {
      await updateDoc(doc(firestore, collectionName, selectedBrand.id), { models: reordered });
      toast({
        title: 'Model Order Saved',
        description: `Updated order for ${reordered.length} models under "${selectedBrand.name}".`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Save Order',
        description: error?.message || 'Failed to reorder models.',
      });
    } finally {
      setIsSavingOrder(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* LEFT PANEL: Brands */}
      <Card className="lg:col-span-4 rounded-xl border border-gray-100 shadow-xs overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-[#edf6f0] text-[#2e5b3e]">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm font-bold text-gray-900">{title}</CardTitle>
                <CardDescription className="text-[11px] text-gray-500">
                  Click a brand to filter models
                </CardDescription>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={openAddBrand}
              className="h-7 px-2.5 rounded-lg text-[11px] font-bold bg-[#1d442d] hover:bg-[#163623] text-white gap-1"
            >
              <Plus className="h-3 w-3" />
              New
            </Button>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-gray-400" />
            <Input
              value={brandSearch}
              onChange={(e) => setBrandSearch(e.target.value)}
              placeholder="Search brands..."
              className="h-8 pl-8 text-xs rounded-lg bg-white border-gray-200"
            />
          </div>
        </CardHeader>

        <CardContent className="p-2 max-h-[580px] overflow-y-auto space-y-1">
          <button
            type="button"
            onClick={() => setSelectedBrandId(ALL_BRANDS_KEY)}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors',
              selectedBrandId === ALL_BRANDS_KEY
                ? 'bg-[#1d442d] text-white shadow-xs'
                : 'hover:bg-emerald-50/80 text-gray-800'
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Cpu
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  selectedBrandId === ALL_BRANDS_KEY ? 'text-emerald-200' : 'text-[#52ab76]'
                )}
              />
              <span className="text-xs font-bold truncate">All Models</span>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[10px] font-bold px-2 py-0 h-5 shrink-0 border-0',
                selectedBrandId === ALL_BRANDS_KEY
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-50 text-[#2e5b3e]'
              )}
            >
              {totalModelsCount}
            </Badge>
          </button>

          {sortedBrands.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">No brands found.</div>
          ) : (
            sortedBrands.map((brand) => {
              const isActive = selectedBrandId === brand.id;
              const count = getBrandModels(brand).length;
              const devType = (brand as any).deviceType;
              return (
                <div
                  key={brand.id}
                  onClick={() => setSelectedBrandId(brand.id)}
                  className={cn(
                    'group flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors border',
                    isActive
                      ? 'bg-[#edf6f0] border-emerald-300/80 text-[#1d442d]'
                      : 'bg-white border-transparent hover:bg-emerald-50/60 text-gray-800'
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{brand.name}</div>
                    {devType && (
                      <div className="text-[10px] text-gray-500 truncate mt-0.5">{devType}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] font-bold px-1.5 py-0 h-5 border-0',
                        count === 0
                          ? 'bg-red-50 text-red-600'
                          : isActive
                            ? 'bg-[#1d442d] text-white'
                            : 'bg-gray-100 text-gray-600'
                      )}
                    >
                      {count}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditBrand(brand);
                      }}
                      className="h-6 w-6 rounded-md text-gray-500 hover:text-[#1d442d] hover:bg-white/80 opacity-70 group-hover:opacity-100"
                      title="Edit brand"
                    >
                      <Edit className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBrandToDelete(brand);
                      }}
                      className="h-6 w-6 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 opacity-70 group-hover:opacity-100"
                      title="Delete brand"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* RIGHT PANEL: Models */}
      <Card className="lg:col-span-8 rounded-xl border border-gray-100 shadow-xs overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-sm font-bold text-gray-900 truncate">
                  {selectedBrand ? `${selectedBrand.name} — Models` : `All ${title.replace(/ Brands$/i, '')} Models`}
                </CardTitle>
                <Badge
                  variant="outline"
                  className="text-[10px] font-bold bg-[#edf6f0] text-[#2e5b3e] border-emerald-200"
                >
                  {filteredModels.length} Model{filteredModels.length !== 1 ? 's' : ''}
                </Badge>
              </div>
              <CardDescription className="text-[11px] text-gray-500 mt-0.5">
                {canDragModels
                  ? isSavingOrder
                    ? 'Saving new model order...'
                    : 'Drag the handle on any row to arrange model order.'
                  : 'Select a specific brand on the left to drag and reorder its models.'}
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-48 sm:w-56">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-gray-400" />
                <Input
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models..."
                  className="h-8 pl-8 text-xs rounded-lg bg-white border-gray-200"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={openAddModel}
                disabled={brands.length === 0}
                className="h-8 px-3 rounded-lg text-xs font-bold bg-[#1d442d] hover:bg-[#163623] text-white gap-1 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Model
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="max-h-[580px] overflow-y-auto">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleModelDragEnd}
            >
              <Table>
                <TableHeader className="bg-[#edf6f0] sticky top-0 z-10 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    {canDragModels && (
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-3 pr-1 w-14">
                        #
                      </TableHead>
                    )}
                    <TableHead
                      className={cn(
                        'text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9',
                        !canDragModels && 'pl-4'
                      )}
                    >
                      Model Name
                    </TableHead>
                    {selectedBrandId === ALL_BRANDS_KEY && (
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                        Brand
                      </TableHead>
                    )}
                    <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-4 w-24">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-gray-100">
                  {filteredModels.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={
                          (canDragModels ? 1 : 0) +
                          (selectedBrandId === ALL_BRANDS_KEY ? 3 : 2)
                        }
                        className="h-36 text-center text-xs text-gray-500"
                      >
                        <div className="flex flex-col items-center gap-2">
                          <span>
                            {brands.length === 0
                              ? 'Add a brand on the left to start adding models.'
                              : selectedBrand
                                ? `No models yet under "${selectedBrand.name}".`
                                : 'No models match your search.'}
                          </span>
                          {brands.length > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={openAddModel}
                              className="h-7 text-xs rounded-lg border-emerald-200 text-[#1d442d] hover:bg-emerald-50 gap-1"
                            >
                              <Plus className="h-3 w-3" />
                              Add Model
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    <SortableContext
                      items={filteredModels.map((item) => item.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {filteredModels.map((item, index) => (
                        <SortableModelRow
                          key={item.id}
                          item={item}
                          index={index}
                          canDrag={canDragModels}
                          showBrandColumn={selectedBrandId === ALL_BRANDS_KEY}
                          onSelectBrand={setSelectedBrandId}
                          onEdit={openEditModel}
                          onDelete={(brand, modelName) => setModelToDelete({ brand, modelName })}
                        />
                      ))}
                    </SortableContext>
                  )}
                </TableBody>
              </Table>
            </DndContext>
          </div>
        </CardContent>
      </Card>

      {/* SUB-WINDOW: Add / Edit Brand */}
      <Dialog
        open={brandDialogOpen}
        onOpenChange={(open) => {
          setBrandDialogOpen(open);
          if (!open) setEditingBrand(null);
        }}
      >
        <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <Database className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {editingBrand ? `Edit Brand` : `Add New Brand`}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  {title} catalog entry.
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => {
                setBrandDialogOpen(false);
                setEditingBrand(null);
              }}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleBrandSubmit} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
            {collectionName === 'otherDeviceBrands' && (
              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  Device Type *
                </Label>
                <Select onValueChange={setDeviceTypeInput} value={deviceTypeInput}>
                  <SelectTrigger className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs">
                    <SelectValue placeholder="Select a device type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {deviceOptions.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Brand Name *
              </Label>
              <Input
                value={brandNameInput}
                onChange={(e) => setBrandNameInput(e.target.value)}
                placeholder="e.g. Hikvision, Dahua, Uniview"
                className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setBrandDialogOpen(false);
                  setEditingBrand(null);
                }}
                className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
              >
                {isSaving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                {editingBrand ? 'Save Changes' : 'Add Brand'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* SUB-WINDOW: Add / Edit Model */}
      <Dialog
        open={modelDialogOpen}
        onOpenChange={(open) => {
          setModelDialogOpen(open);
          if (!open) setEditingModel(null);
        }}
      >
        <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <Cpu className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {editingModel ? 'Edit Model' : 'Add New Model'}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  Assign model name under a brand in {title}.
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => {
                setModelDialogOpen(false);
                setEditingModel(null);
              }}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleModelSubmit} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Brand *
              </Label>
              <Select onValueChange={setModelBrandIdInput} value={modelBrandIdInput}>
                <SelectTrigger className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs">
                  <SelectValue placeholder="Select a brand" />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-64">
                  {sortedBrands.map((b) => (
                    <SelectItem key={b.id} value={b.id} className="text-xs">
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Model Name *
              </Label>
              <Input
                value={modelNameInput}
                onChange={(e) => setModelNameInput(e.target.value)}
                placeholder="e.g. DS-2CD2143G0-I, DS-7608NI-K2"
                className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setModelDialogOpen(false);
                  setEditingModel(null);
                }}
                className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
              >
                {isSaving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                {editingModel ? 'Save Changes' : 'Add Model'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE BRAND CONFIRMATION */}
      <AlertDialog open={Boolean(brandToDelete)} onOpenChange={(open) => !open && setBrandToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Brand?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete &quot;{brandToDelete?.name}&quot; and all of its models.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteBrand}
              disabled={isDeleting}
              className={buttonVariants({ variant: 'destructive' })}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DELETE MODEL CONFIRMATION */}
      <AlertDialog open={Boolean(modelToDelete)} onOpenChange={(open) => !open && setModelToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Model?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &quot;{modelToDelete?.modelName}&quot; from &quot;{modelToDelete?.brand.name}&quot;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteModel}
              disabled={isDeleting}
              className={buttonVariants({ variant: 'destructive' })}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
