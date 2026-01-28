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

const WorkLogUserSchema = z.object({
  uid: z.string(),
  displayName: z.string(),
});

const WorkLogSchema = z.object({
  id: z.string(),
  date: z.string(),
  timeIn: z.string(),
  timeOut: z.string(),
  hours: z.number(),
  quantityDone: z.number().optional().nullable(),
  description: z.string().optional().nullable(),
  users: z.array(WorkLogUserSchema),
});


const TaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  priority: z.enum(['Low', 'Medium', 'High']),
  dueDate: z.string(),
  loggedHours: z.number().optional(),
  minutesPerQty: z.number(),
  quantity: z.number().optional(),
  notes: z.string().optional(),
  updatedAt: z.string().optional(),
  workLogs: z.array(WorkLogSchema).optional(),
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
  Based on the tasks updated today, generate a brief, encouraging summary of what was accomplished.

  Updated Tasks:
  {{#each tasks}}
  - Task: {{{name}}} (Status: {{{status}}})
  {{/each}}

  Your summary should highlight completed tasks and tasks that are now in progress.
  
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
