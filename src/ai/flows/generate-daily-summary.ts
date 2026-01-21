'use server';

/**
 * @fileOverview Generates a daily summary of project progress.
 *
 * - generateDailySummary - A function that generates a daily summary.
 * - GenerateDailySummaryInput - The input type for the generateDailySummary function.
 * - GenerateDailySummaryOutput - The return type for the generateDailySummary function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const WorkLogSchema = z.object({
  id: z.string(),
  date: z.string(),
  timeIn: z.string(),
  timeOut: z.string(),
  hours: z.number(),
  quantityDone: z.number().optional(),
});

const TaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  priority: z.enum(['Low', 'Medium', 'High']),
  dueDate: z.string(),
  loggedHours: z.number(),
  estimatedHours: z.number(),
  quantity: z.number().optional(),
  notes: z.string().optional(),
  updatedAt: z.string().optional(),
  workLogs: z.array(WorkLogSchema).optional().describe('Work logs for the task'),
});

const GenerateDailySummaryInputSchema = z.object({
  tasks: z.array(TaskSchema).describe('Array of tasks updated today.'),
  projectName: z.string().describe('Name of the project.'),
});
export type GenerateDailySummaryInput = z.infer<typeof GenerateDailySummaryInputSchema>;

const GenerateDailySummaryOutputSchema = z.object({
  summary: z.string().describe('A concise summary of the progress made today, written in a conversational tone. Mention key accomplishments and what is still in progress.'),
  completedTasks: z.array(z.string()).describe('A list of names of tasks that were completed today.'),
  whatsNext: z.string().describe('A brief suggestion for what to focus on next, based on the remaining tasks.'),
});
export type GenerateDailySummaryOutput = z.infer<typeof GenerateDailySummaryOutputSchema>;

export async function generateDailySummary(input: GenerateDailySummaryInput): Promise<GenerateDailySummaryOutput> {
  return generateDailySummaryFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateDailySummaryPrompt',
  input: {schema: GenerateDailySummaryInputSchema.extend({ currentDate: z.string() }) },
  output: {schema: GenerateDailySummaryOutputSchema},
  prompt: `You are an expert project manager providing a daily progress update for the project "{{projectName}}".

  Today's date is {{currentDate}}.
  Based on the tasks updated today, and especially work logs with today's date, generate a brief, encouraging summary of what was accomplished.

  Updated Tasks & Work Logs:
  {{#each tasks}}
  - Task: {{{name}}} (Status: {{{status}}})
    {{#if workLogs}}
      Work logged:
      {{#each workLogs}}
        - Date: {{{date}}}, From: {{{timeIn}}} to {{{timeOut}}} ({{hours}} hours). {{#if quantityDone}}Quantity done: {{{quantityDone}}}{{/if}}
      {{/each}}
    {{else}}
      - No specific work logs for this task.
    {{/if}}
  {{/each}}

  Your summary should highlight completed tasks and tasks that are now in progress, focusing on work done today.
  
  Also, provide a "What's Next" section suggesting a next task to focus on.
  
  Output in JSON format.
  `,
});

const generateDailySummaryFlow = ai.defineFlow(
  {
    name: 'generateDailySummaryFlow',
    inputSchema: GenerateDailySummaryInputSchema,
    outputSchema: GenerateDailySummaryOutputSchema,
  },
  async input => {
    const {output} = await prompt({
        ...input,
        currentDate: new Date().toLocaleDateString(),
    });
    return output!;
  }
);
