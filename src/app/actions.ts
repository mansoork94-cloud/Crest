'use server';

import { predictProjectCompletion, type PredictProjectCompletionInput } from '@/ai/flows/predict-project-completion';
import type { Project } from '@/lib/types';
import { z } from 'zod';

const ActionError = z.object({
  error: z.string(),
});

export async function getCompletionPrediction(project: Project) {
  try {
    const allTasks = project.workScopes.flatMap(ws => ws.tasks);
    const input: PredictProjectCompletionInput = {
      projectDescription: project.description,
      tasks: allTasks.map(task => ({
        taskName: task.name,
        dueDate: new Date(task.dueDate).toISOString(),
        loggedHours: task.loggedHours,
        estimatedHours: task.estimatedHours,
      })),
    };

    const prediction = await predictProjectCompletion(input);
    return prediction;
  } catch (error) {
    console.error('Error in getCompletionPrediction:', error);
    const safeError = ActionError.parse({ error: 'An unexpected error occurred while generating the prediction.' });
    return safeError;
  }
}
