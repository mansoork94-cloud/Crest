'use server';

/**
 * @fileOverview Predicts project completion dates based on logged hours.
 *
 * - predictProjectCompletion - A function that predicts project completion.
 * - PredictProjectCompletionInput - The input type for the predictProjectCompletion function.
 * - PredictProjectCompletionOutput - The return type for the predictProjectCompletion function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const PredictProjectCompletionInputSchema = z.object({
  projectDescription: z.string().describe('Description of the project.'),
  tasks: z
    .array(
      z.object({
        taskName: z.string().describe('Name of the task.'),
        dueDate: z.string().describe('Due date of the task (ISO format).'),
        loggedHours: z.number().describe('Number of hours logged for the task.'),
        estimatedHours: z.number().describe('Estimated total hours for the task.'),
      })
    )
    .describe('Array of tasks within the project.'),
});
export type PredictProjectCompletionInput = z.infer<typeof PredictProjectCompletionInputSchema>;

const PredictProjectCompletionOutputSchema = z.object({
  predictedCompletionDate: z.string().describe('Predicted completion date of the project (ISO format).'),
  confidenceLevel: z.string().describe('Confidence level of the prediction (Low, Medium, High).'),
  summary: z.string().describe('Summary of the factors influencing the prediction.'),
});
export type PredictProjectCompletionOutput = z.infer<typeof PredictProjectCompletionOutputSchema>;

export async function predictProjectCompletion(input: PredictProjectCompletionInput): Promise<PredictProjectCompletionOutput> {
  return predictProjectCompletionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'predictProjectCompletionPrompt',
  input: {schema: PredictProjectCompletionInputSchema},
  output: {schema: PredictProjectCompletionOutputSchema},
  prompt: `You are an expert project manager who can predict project completion dates based on logged hours and task details.

  Analyze the provided project description and task information to estimate the project's likely completion date, confidence level, and influencing factors.

  Project Description: {{{projectDescription}}}
  Tasks:
  {{#each tasks}}
  - Task Name: {{{taskName}}}, Due Date: {{{dueDate}}}, Logged Hours: {{{loggedHours}}}, Estimated Hours: {{{estimatedHours}}}
  {{/each}}

  Consider factors like the rate of progress, remaining tasks, and any potential roadblocks.

  Ensure the predictedCompletionDate is in ISO format.
  Provide a confidenceLevel (Low, Medium, High) based on the data available and the certainty of the prediction.
  In the summary, briefly explain the factors that influenced the prediction, such as fast progress, potential delays, or lack of sufficient data.
  Output in JSON format.
  `,
});

const predictProjectCompletionFlow = ai.defineFlow(
  {
    name: 'predictProjectCompletionFlow',
    inputSchema: PredictProjectCompletionInputSchema,
    outputSchema: PredictProjectCompletionOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
