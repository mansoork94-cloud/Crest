'use client';

import { useState } from 'react';
import type { SiteDetail, SiteAttachment } from '@/lib/types';
import { apiUpdateDoc } from '@/lib/api-mutations';
import { Button } from '@/components/ui/button';
import { File, Paperclip, Download, Trash2, FileText, Image as ImageIcon, FileArchive, Loader2, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';

interface SiteAttachmentsProps {
  siteDetail: SiteDetail;
  canManage: boolean;
}

export default function SiteAttachments({ siteDetail, canManage }: SiteAttachmentsProps) {
  const { toast } = useToast();
  const [isUploading, setIsSaving] = useState(false);

  // Safely ensure attachments is always an array
  const attachmentsList = Array.isArray(siteDetail.attachments) ? siteDetail.attachments : [];

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return <ImageIcon className="h-4 w-4 text-blue-500" />;
    if (type === 'application/pdf') return <FileText className="h-4 w-4 text-red-500" />;
    if (type.includes('zip') || type.includes('compressed')) return <FileArchive className="h-4 w-4 text-amber-500" />;
    return <File className="h-4 w-4 text-gray-500" />;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Limit: 20MB per file
    const MAX_FILE_SIZE = 20 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      toast({
        variant: 'destructive',
        title: 'File too large',
        description: 'Please upload files smaller than 20MB.',
      });
      e.target.value = '';
      return;
    }

    setIsSaving(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        if (typeof reader.result === 'string') {
          const newAttachment: SiteAttachment = {
            id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
            name: file.name,
            url: reader.result,
            type: file.type,
            size: file.size,
            createdAt: new Date().toISOString(),
          };

          const updatedAttachments = [...attachmentsList, newAttachment];
          await apiUpdateDoc(`siteDetails/${siteDetail.id}`, { attachments: updatedAttachments });
          toast({ title: 'File Attached', description: `Successfully added ${file.name}` });
        }
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'Upload Failed',
          description: err?.message || 'Could not save attachment. Try a smaller file.',
        });
      } finally {
        e.target.value = '';
        setIsSaving(false);
      }
    };
    reader.onerror = () => {
      toast({
        variant: 'destructive',
        title: 'Read Failed',
        description: 'Could not read the selected file.',
      });
      e.target.value = '';
      setIsSaving(false);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAttachment = async (id: string) => {
    if (!canManage) return;
    try {
      const updatedAttachments = attachmentsList.filter(a => a.id !== id);
      await apiUpdateDoc(`siteDetails/${siteDetail.id}`, { attachments: updatedAttachments });
      toast({ title: 'Attachment Removed' });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err?.message || 'Could not remove attachment.',
      });
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    const kb = bytes / 1024;
    if (kb < 1024) return kb.toFixed(1) + ' KB';
    return (kb / 1024).toFixed(1) + ' MB';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100/80 text-[#52ab76]">
            <Paperclip className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">Site Attachments</h3>
            <p className="text-xs text-gray-500">Attach maps, technical drawings, or compliance documents (Max 20MB).</p>
          </div>
        </div>
        {canManage && (
          <div className="flex items-center gap-2 self-end sm:self-auto">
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
              className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-9 px-4 text-xs font-semibold shadow-xs transition-colors"
            >
              {isUploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
              Attach File
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-gray-100 overflow-hidden bg-white shadow-xs">
        <Table>
          <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">File Name</TableHead>
              <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Type</TableHead>
              <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Size</TableHead>
              <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Uploaded</TableHead>
              <TableHead className="py-2.5 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {attachmentsList.length > 0 ? (
              attachmentsList.map((file) => (
                <TableRow key={file.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                  <TableCell className="py-3 font-semibold text-xs text-gray-900">
                    <div className="flex items-center gap-2">
                      {getFileIcon(file.type)}
                      <span className="truncate max-w-[250px]">{file.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 text-xs text-gray-500 uppercase">{file.type.split('/')[1] || 'File'}</TableCell>
                  <TableCell className="py-3 text-xs text-gray-500">{formatFileSize(file.size)}</TableCell>
                  <TableCell className="py-3 text-xs text-gray-500">{file.createdAt ? format(new Date(file.createdAt), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                  <TableCell className="py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-600 hover:text-[#52ab76] hover:bg-emerald-50 rounded-lg" asChild>
                        <a href={file.url} target="_blank" rel="noopener noreferrer" download={file.name}>
                          <Download className="h-4 w-4" />
                        </a>
                      </Button>
                      {canManage && (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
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
                <TableCell colSpan={5} className="text-center py-10 text-gray-400 text-xs italic">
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
