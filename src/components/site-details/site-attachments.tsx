'use client';

import { useState } from 'react';
import type { SiteDetail, SiteAttachment } from '@/lib/types';
import { useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { File, Paperclip, Download, Trash2, FileText, Image as ImageIcon, FileArchive, Loader2, PlusCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';

interface SiteAttachmentsProps {
  siteDetail: SiteDetail;
  canManage: boolean;
}

export default function SiteAttachments({ siteDetail, canManage }: SiteAttachmentsProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isUploading, setIsSaving] = useState(false);

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return <ImageIcon className="h-4 w-4 text-blue-500" />;
    if (type === 'application/pdf') return <FileText className="h-4 w-4 text-red-500" />;
    if (type.includes('zip') || type.includes('compressed')) return <FileArchive className="h-4 w-4 text-orange-500" />;
    return <File className="h-4 w-4 text-gray-500" />;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // MVP Limit: 750KB per file to avoid Firestore 1MB doc limit (accounting for base64 overhead)
    if (file.size > 750 * 1024) {
      toast({
        variant: 'destructive',
        title: 'File too large',
        description: 'Please upload files smaller than 750KB to ensure database compatibility.',
      });
      return;
    }

    setIsSaving(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        const newAttachment: SiteAttachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
          name: file.name,
          url: reader.result,
          type: file.type,
          size: file.size,
          createdAt: new Date().toISOString(),
        };

        const updatedAttachments = [...(siteDetail.attachments || []), newAttachment];
        const siteRef = doc(firestore, 'siteDetails', siteDetail.id);
        
        updateDocumentNonBlocking(siteRef, { attachments: updatedAttachments });
        
        toast({ title: 'File Attached', description: `Successfully added ${file.name}` });
      }
      setIsSaving(false);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAttachment = (id: string) => {
    if (!canManage) return;
    const updatedAttachments = (siteDetail.attachments || []).filter(a => a.id !== id);
    const siteRef = doc(firestore, 'siteDetails', siteDetail.id);
    updateDocumentNonBlocking(siteRef, { attachments: updatedAttachments });
    toast({ title: 'Attachment Removed' });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    const kb = bytes / 1024;
    if (kb < 1024) return kb.toFixed(1) + ' KB';
    return (kb / 1024).toFixed(1) + ' MB';
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Paperclip className="h-5 w-5" />
            Site Attachments
          </h3>
          <p className="text-xs text-muted-foreground">Attach maps, drawings, or compliance documents (Max 750KB).</p>
        </div>
        {canManage && (
          <div className="flex items-center gap-2">
            <input
              id="file-attachment-upload"
              type="file"
              className="hidden"
              onChange={handleFileUpload}
              disabled={isUploading}
            />
            <Button 
              onClick={() => document.getElementById('file-attachment-upload')?.click()}
              disabled={isUploading}
              size="sm"
            >
              {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
              Attach File
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {siteDetail.attachments && siteDetail.attachments.length > 0 ? (
              siteDetail.attachments.map((file) => (
                <TableRow key={file.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {getFileIcon(file.type)}
                      <span className="truncate max-w-[200px]">{file.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground uppercase">{file.type.split('/')[1] || 'File'}</TableCell>
                  <TableCell className="text-xs">{formatFileSize(file.size)}</TableCell>
                  <TableCell className="text-xs">{format(new Date(file.createdAt), 'MMM dd, yyyy')}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                        <a href={file.url} target="_blank" rel="noopener noreferrer">
                          <Download className="h-4 w-4" />
                        </a>
                      </Button>
                      {canManage && (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-destructive"
                          onClick={() => handleDeleteAttachment(file.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-center h-24 text-muted-foreground italic">
                  No attachments found for this site.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
