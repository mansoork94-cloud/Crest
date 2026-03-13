'use client';

import { useState } from 'react';
import type { CameraBrand, NVRBrand, OtherDeviceBrand } from '@/lib/types';
import { Accordion, AccordionContent, AccordionItem } from '@/components/ui/accordion';
import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { ChevronDown, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PlusCircle, Edit, Trash2 } from 'lucide-react';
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
  DialogContent as DialogContentComponent,
  DialogHeader as DialogHeaderComponent,
  DialogTitle as DialogTitleComponent,
  DialogDescription as DialogDescriptionComponent,
  DialogFooter as DialogFooterComponent,
  DialogClose,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import { collection, doc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Brand = CameraBrand | NVRBrand | OtherDeviceBrand;

interface DeviceBrandManagerProps {
    title: string;
    collectionName: 'cameraBrands' | 'nvrBrands' | 'otherDeviceBrands';
    brands: Brand[];
}

const deviceOptions = ["Core Switch", "Distribution Switch", "Edge Switch", "UPS", "Rack", "Screen", "VMS"];

export default function DeviceBrandManager({ title, collectionName, brands }: DeviceBrandManagerProps) {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
    const [newBrandName, setNewBrandName] = useState('');
    const [newDeviceType, setNewDeviceType] = useState('');
    const [brandToEdit, setBrandToEdit] = useState<Brand | null>(null);
    const [editedBrandName, setEditedBrandName] = useState('');
    const [brandToDelete, setBrandToDelete] = useState<Brand | null>(null);
    const [modelToAction, setModelToAction] = useState<{ brand: Brand, modelName: string | null } | null>(null);
    const [showAddModelDialog, setShowAddModelDialog] = useState(false);
    const [newModelName, setNewModelName] = useState('');
    
    // States for editing models
    const [modelToEdit, setModelToEdit] = useState<{ brand: Brand, oldName: string } | null>(null);
    const [editedModelName, setEditedModelName] = useState('');

    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const handleAddBrand = async () => {
        if (!firestore || !newBrandName.trim()) return;
        
        const brandData: any = { 
          name: newBrandName.trim(), 
          models: [],
          createdAt: new Date().toISOString()
        };

        if (collectionName === 'otherDeviceBrands') {
            if (!newDeviceType) {
                toast({ variant: 'destructive', title: 'Device Type Required', description: 'Please select a device type for the brand.' });
                return;
            }
            brandData.deviceType = newDeviceType;
        }

        setIsSaving(true);
        // Artificial delay for Saving Progress visibility
        await new Promise(resolve => setTimeout(resolve, 800));

        try {
            await addDoc(collection(firestore, collectionName), brandData);
            toast({ title: 'Brand added successfully' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error adding brand', description: error.message });
        }
        setIsSaving(false);
        setShowAddBrandDialog(false);
        setNewBrandName('');
        setNewDeviceType('');
    };
    
    const handleUpdateBrand = async () => {
        if (!firestore || !brandToEdit || !editedBrandName.trim()) return;
        setIsSaving(true);
        // Artificial delay for Saving Progress visibility
        await new Promise(resolve => setTimeout(resolve, 800));
        try {
            await updateDoc(doc(firestore, collectionName, brandToEdit.id), { name: editedBrandName.trim() });
            toast({ title: 'Brand updated successfully' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error updating brand', description: error.message });
        }
        setIsSaving(false);
        setBrandToEdit(null);
        setEditedBrandName('');
    };

    const handleDeleteBrand = async () => {
        if (!firestore || !brandToDelete) return;
        setIsDeleting(true);
        // Artificial delay for Saving Progress visibility
        await new Promise(resolve => setTimeout(resolve, 800));
        try {
            await deleteDoc(doc(firestore, collectionName, brandToDelete.id));
            toast({ title: 'Brand deleted successfully' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error deleting brand', description: error.message });
        }
        setIsDeleting(false);
        setBrandToDelete(null);
    };

    const handleAddModel = async () => {
        if (!firestore || !modelToAction || !modelToAction.brand || !newModelName.trim()) return;
        const brand = modelToAction.brand;
        setIsSaving(true);
        // Artificial delay for Saving Progress visibility
        await new Promise(resolve => setTimeout(resolve, 800));
        try {
            const updatedModels = [...(brand.models || []), newModelName.trim()];
            await updateDoc(doc(firestore, collectionName, brand.id), { models: updatedModels });
            toast({ title: 'Model added successfully' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error adding model', description: error.message });
        }
        setIsSaving(false);
        setShowAddModelDialog(false);
        setNewModelName('');
    };

    const handleDeleteModel = async (brand: Brand, modelToDelete: string) => {
        if (!firestore) return;
        try {
            const updatedModels = brand.models.filter(m => m !== modelToDelete);
            await updateDoc(doc(firestore, collectionName, brand.id), { models: updatedModels });
            toast({ title: 'Model deleted successfully' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error deleting model', description: error.message });
        }
    };

    const handleUpdateModel = async () => {
        if (!firestore || !modelToEdit || !editedModelName.trim()) return;
        const { brand, oldName } = modelToEdit;
        setIsSaving(true);
        // Artificial delay for Saving Progress visibility
        await new Promise(resolve => setTimeout(resolve, 800));
        try {
            const updatedModels = brand.models.map(m => m === oldName ? editedModelName.trim() : m);
            await updateDoc(doc(firestore, collectionName, brand.id), { models: updatedModels });
            toast({ title: 'Model updated successfully' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error updating model', description: error.message });
        }
        setIsSaving(false);
        setModelToEdit(null);
        setEditedModelName('');
    };


    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{title}</CardTitle>
                <Button onClick={() => setShowAddBrandDialog(true)}><PlusCircle className="mr-2 h-4 w-4"/>Add Brand</Button>
            </CardHeader>
            <CardContent>
                <Accordion type="multiple" className="w-full">
                    {brands.map(brand => (
                        <AccordionItem value={brand.id} key={brand.id}>
                             <AccordionPrimitive.Header className="flex items-center">
                                <AccordionPrimitive.Trigger
                                className={cn(
                                    "flex flex-1 items-center justify-between py-4 font-medium transition-all hover:underline [&[data-state=open]>svg]:rotate-180",
                                    "px-4"
                                )}
                                >
                                    <span>{brand.name} {collectionName === 'otherDeviceBrands' && (brand as OtherDeviceBrand).deviceType && `(${(brand as OtherDeviceBrand).deviceType})`}</span>
                                    <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                                </AccordionPrimitive.Trigger>
                                <div className="flex items-center gap-2 pr-4">
                                    <Button variant="ghost" size="icon" onClick={() => { setBrandToEdit(brand); setEditedBrandName(brand.name); }}>
                                        <Edit className="h-4 w-4"/>
                                    </Button>
                                     <Button variant="ghost" size="icon" onClick={() => setBrandToDelete(brand)}>
                                        <Trash2 className="h-4 w-4 text-destructive"/>
                                    </Button>
                                </div>
                            </AccordionPrimitive.Header>
                            <AccordionContent>
                                <div className="pl-4 pr-8">
                                    <div className="flex justify-between items-center mb-2">
                                        <h4 className="font-semibold">Models</h4>
                                        <Button size="sm" variant="outline" onClick={() => { setModelToAction({ brand, modelName: '' }); setShowAddModelDialog(true); }}>
                                            <PlusCircle className="mr-2 h-4 w-4"/>Add Model
                                        </Button>
                                    </div>
                                     {brand.models && brand.models.length > 0 ? (
                                        <ul className="space-y-1">
                                            {brand.models.map(model => (
                                                <li key={model} className="flex justify-between items-center px-2 py-1 hover:bg-muted rounded-md group">
                                                    <span>{model}</span>
                                                    <div className="flex items-center gap-1">
                                                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setModelToEdit({ brand, oldName: model }); setEditedModelName(model); }}>
                                                            <Edit className="h-4 w-4" />
                                                        </Button>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDeleteModel(brand, model)}>
                                                            <Trash2 className="h-4 w-4 text-destructive"/>
                                                        </Button>
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-muted-foreground text-sm">No models added for this brand yet.</p>
                                    )}
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    ))}
                </Accordion>
            </CardContent>

             {/* Add Brand Dialog */}
            <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
                 <DialogContentComponent>
                    <DialogHeaderComponent>
                        <DialogTitleComponent>Add New Brand</DialogTitleComponent>
                    </DialogHeaderComponent>
                    <div className="space-y-4 py-2">
                         {collectionName === 'otherDeviceBrands' && (
                            <Select value={newDeviceType} onValueChange={setNewDeviceType} disabled={isSaving}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select a device type" />
                                </SelectTrigger>
                                <SelectContent>
                                    {deviceOptions.map(option => (
                                        <SelectItem key={option} value={option}>{option}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                        <Input value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="Brand Name" disabled={isSaving}/>
                    </div>
                    <DialogFooterComponent>
                        <DialogClose asChild><Button variant="outline" type="button" disabled={isSaving}>Cancel</Button></DialogClose>
                        <Button onClick={handleAddBrand} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : 'Add'}
                        </Button>
                    </DialogFooterComponent>
                </DialogContentComponent>
            </Dialog>

             {/* Edit Brand Dialog */}
            <Dialog open={!!brandToEdit} onOpenChange={() => !isSaving && setBrandToEdit(null)}>
                <DialogContentComponent>
                    <DialogHeaderComponent>
                        <DialogTitleComponent>Edit Brand</DialogTitleComponent>
                    </DialogHeaderComponent>
                    <Input value={editedBrandName} onChange={(e) => setEditedBrandName(e.target.value)} placeholder="Brand Name" disabled={isSaving}/>
                    <DialogFooterComponent>
                        <DialogClose asChild><Button variant="outline" type="button" disabled={isSaving}>Cancel</Button></DialogClose>
                        <Button onClick={handleUpdateBrand} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : 'Save'}
                        </Button>
                    </DialogFooterComponent>
                </DialogContentComponent>
            </Dialog>

            {/* Delete Brand Alert */}
            <AlertDialog open={!!brandToDelete} onOpenChange={() => !isDeleting && setBrandToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the brand "{brandToDelete?.name}" and all its models. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteBrand} disabled={isDeleting} className={buttonVariants({variant: "destructive"})}>
                            {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isDeleting ? 'Deleting...' : 'Delete'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            {/* Add Model Dialog */}
            <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
                <DialogContentComponent>
                    <DialogHeaderComponent>
                        <DialogTitleComponent>Add New Model to {modelToAction?.brand?.name}</DialogTitleComponent>
                    </DialogHeaderComponent>
                    <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)} placeholder="Model Name" disabled={isSaving}/>
                    <DialogFooterComponent>
                        <DialogClose asChild><Button variant="outline" type="button" disabled={isSaving}>Cancel</Button></DialogClose>
                        <Button onClick={handleAddModel} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : 'Add'}
                        </Button>
                    </DialogFooterComponent>
                </DialogContentComponent>
            </Dialog>

            {/* Edit Model Dialog */}
            <Dialog open={!!modelToEdit} onOpenChange={() => !isSaving && setModelToEdit(null)}>
                <DialogContentComponent>
                    <DialogHeaderComponent>
                        <DialogTitleComponent>Edit Model</DialogTitleComponent>
                        <DialogDescriptionComponent>
                            Rename the model for {modelToEdit?.brand?.name}.
                        </DialogDescriptionComponent>
                    </DialogHeaderComponent>
                    <Input value={editedModelName} onChange={(e) => setEditedModelName(e.target.value)} placeholder="Model Name" disabled={isSaving}/>
                    <DialogFooterComponent>
                        <DialogClose asChild><Button variant="outline" type="button" disabled={isSaving}>Cancel</Button></DialogClose>
                        <Button onClick={handleUpdateModel} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : 'Save'}
                        </Button>
                    </DialogFooterComponent>
                </DialogContentComponent>
            </Dialog>
        </Card>
    );
}
