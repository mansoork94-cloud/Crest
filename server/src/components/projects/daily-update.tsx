'use client';

import { useState, useTransition, useMemo } from 'react';
import type { Project } from '@/lib/types';
import { getDailySummary } from '@/app/actions';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import type { GenerateDailySummaryOutput } from '@/ai/flows/generate-daily-summary';
import { Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Separator } from '../ui/separator';

type SummaryResult = GenerateDailySummaryOutput | { error: string };

export default function DailyUpdate({ project }: { project: Project }) {
  const [isPending, startTransition] = useTransition();
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const { toast } = useToast();

function getSafeWorkScopes(wsData: any): any[] {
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

  const allTasks = useMemo(() => {
    const scopes = getSafeWorkScopes(project?.workScopes);
    return scopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
  }, [project?.workScopes]);

  const handleGenerateSummary = () => {
    startTransition(async () => {
      const today = new Date();
      const twentyFourHoursAgo = new Date(today.getTime() - 24 * 60 * 60 * 1000);

      const updatedTasks = allTasks.filter(task => 
        task.updatedAt && new Date(task.updatedAt) > twentyFourHoursAgo
      );

      if (updatedTasks.length === 0) {
        toast({
          title: 'No Recent Updates',
          description: 'No tasks have been updated in the last 24 hours.',
        });
        return;
      }

      const result = await getDailySummary(updatedTasks, project.name);
      if (result && 'error' in result) {
        toast({
          variant: 'destructive',
          title: 'Summary Failed',
          description: result.error,
        });
      } else {
        setSummary(result);
      }
    });
  };

  const summaryData = summary && 'summary' in summary ? summary : null;

  return (
    <>
      <Button onClick={handleGenerateSummary} disabled={isPending} variant="outline">
        <Sparkles className="mr-2 h-4 w-4" />
        {isPending ? 'Generating...' : 'Daily Update'}
      </Button>

      <AlertDialog open={!!summary} onOpenChange={() => setSummary(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-headline flex items-center gap-2">
                <Sparkles /> AI Daily Update
            </AlertDialogTitle>
            {summaryData ? (
                <div className="text-left pt-4 space-y-4">
                    <p>{summaryData.summary}</p>
                    
                    {summaryData.completedTasks.length > 0 && (
                        <Card>
                            <CardHeader className="p-4">
                                <CardTitle className="text-base">Completed Today ✅</CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <ul className="list-disc list-inside text-sm text-muted-foreground">
                                    {summaryData.completedTasks.map((taskName, i) => <li key={i}>{taskName}</li>)}
                                </ul>
                            </CardContent>
                        </Card>
                    )}

                    <Separator />

                    <div>
                        <p className="font-semibold mb-2">What's Next?</p>
                        <p className="text-sm text-muted-foreground">{summaryData.whatsNext}</p>
                    </div>
                </div>
            ) : (
                <AlertDialogDescription>
                    Could not generate a summary at this time.
                </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
