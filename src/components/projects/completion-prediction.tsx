'use client';

import { useState, useTransition } from 'react';
import type { Project } from '@/lib/types';
import { getCompletionPrediction } from '@/app/actions';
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
import type { PredictProjectCompletionOutput } from '@/ai/flows/predict-project-completion';
import { Wand2 } from 'lucide-react';
import { Badge } from '../ui/badge';
import { format } from 'date-fns';

type PredictionResult = PredictProjectCompletionOutput | { error: string };

const confidenceStyles = {
    High: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-200 dark:border-green-500/50',
    Medium: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300 border-yellow-200 dark:border-yellow-500/50',
    Low: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-200 dark:border-red-500/50',
};

export default function CompletionPrediction({ project }: { project: Project }) {
  const [isPending, startTransition] = useTransition();
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const { toast } = useToast();

  const handlePredict = () => {
    startTransition(async () => {
      const result = await getCompletionPrediction(project);
      if (result && 'error' in result) {
        toast({
          variant: 'destructive',
          title: 'Prediction Failed',
          description: result.error,
        });
      } else {
        setPrediction(result);
      }
    });
  };

  const predictionData = prediction && 'predictedCompletionDate' in prediction ? prediction : null;
  const confidence = predictionData?.confidenceLevel as keyof typeof confidenceStyles | undefined;


  return (
    <>
      <Button onClick={handlePredict} disabled={isPending}>
        <Wand2 className="mr-2 h-4 w-4 animate-pulse" />
        {isPending ? 'Predicting...' : 'Predict Completion'}
      </Button>

      <AlertDialog open={!!prediction} onOpenChange={() => setPrediction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-headline flex items-center gap-2">
                <Wand2 /> AI-Powered Prediction
            </AlertDialogTitle>
            {predictionData ? (
                <div>
                    <div className="text-center my-6">
                        <p className="text-sm text-muted-foreground">Predicted Completion Date</p>
                        <p className="text-4xl font-bold font-headline text-primary mt-1">
                            {format(new Date(predictionData.predictedCompletionDate), 'MMMM do, yyyy')}
                        </p>
                        {confidence && (
                            <Badge variant="outline" className={`mt-2 ${confidenceStyles[confidence]}`}>
                                {predictionData.confidenceLevel} Confidence
                            </Badge>
                        )}
                    </div>
                    <AlertDialogDescription className="text-left">
                        <p className="font-semibold mb-2">Summary:</p>
                        {predictionData.summary}
                    </AlertDialogDescription>
                </div>
            ) : (
                <AlertDialogDescription>
                    Could not generate a prediction at this time.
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
