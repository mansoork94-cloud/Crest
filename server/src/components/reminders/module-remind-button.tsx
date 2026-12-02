'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { BellRing, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';

export type RemindableModule = 'troubleshooting' | 'generalTasks' | 'siteVisits' | 'inspections';

export function ModuleRemindButton({
  module,
  itemId,
  pendingCount,
  compact = false,
}: {
  module: RemindableModule;
  itemId?: string;
  pendingCount?: number;
  compact?: boolean;
}) {
  const [sending, setSending] = useState(false);
  const { toast } = useToast();

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setSending(true);
    try {
      const res = await apiFetch('/api/reminders/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(itemId ? { module, itemId } : { module }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send reminder.');
      }
      toast({
        title: itemId ? 'Reminder Sent' : 'Reminders Sent',
        description:
          json?.notifiedUsers > 0
            ? `Notified ${json.notifiedUsers} assigned user(s) for ${json.unresolvedCount} pending entry(s).`
            : json?.message || 'No assigned users found to notify.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Reminder Failed',
        description: err?.message || 'Could not send reminder.',
      });
    } finally {
      setSending(false);
    }
  };

  if (compact) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={sending}
        onClick={handleClick}
        title="Send reminder to assigned user(s)"
        className="h-7 px-2 rounded-lg text-[10px] font-bold border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100 gap-1"
      >
        {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <BellRing className="h-3 w-3" />}
        Remind
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={sending}
      onClick={handleClick}
      className="rounded-lg px-3.5 h-8.5 text-xs font-bold border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 gap-1.5"
    >
      {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
      Remind Pending{typeof pendingCount === 'number' ? ` (${pendingCount})` : ''}
    </Button>
  );
}
