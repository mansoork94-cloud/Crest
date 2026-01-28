'use server';

/**
 * @fileOverview Generates a daily work schedule.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

// Simplified schemas for AI context
const AISubTaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  priority: z.enum(['Low', 'Medium', 'High']),
  dueDate: z.string(),
  minutesPerQty: z.number().optional(),
  quantity: z.number().optional(),
  quantityDone: z.number().optional(),
});

const AIWorkScopeSchema = z.object({
  id: z.string(),
  name: z.string(),
  tasks: z.array(AISubTaskSchema),
});

const AIProjectMemberSchema = z.object({
  uid: z.string(),
  displayName: z.string().nullable(),
});

const AIProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  members: z.array(AIProjectMemberSchema),
  workScopes: z.array(AIWorkScopeSchema),
});

const AIUserSchema = z.object({
  uid: z.string(),
  displayName: z.string().nullable(),
  role: z.enum(['admin', 'manager', 'staff', 'user']),
  jobTitle: z.string().optional().nullable(),
});

const AIAppointmentMemberSchema = z.object({
  uid: z.string(),
  displayName: z.string().nullable(),
});

const AIAppointmentSchema = z.object({
  title: z.string(),
  date: z.string(),
  time: z.string(),
  members: z.array(AIAppointmentMemberSchema),
});

// Input Schema for the flow
const GenerateWorkScheduleInputSchema = z.object({
  projects: z.array(AIProjectSchema).describe('List of all active projects.'),
  users: z.array(AIUserSchema).describe('List of all available users.'),
  appointments: z.array(AIAppointmentSchema).describe('List of scheduled appointments for the target date.'),
  targetDate: z.string().describe('The target date for the schedule in YYYY-MM-DD format.'),
});
export type GenerateWorkScheduleInput = z.infer<typeof GenerateWorkScheduleInputSchema>;

// Output Schema for the flow
const ScheduledWorkItemSchema = z.object({
  taskName: z.string(),
  taskId: z.string(),
  projectName: z.string(),
  projectId: z.string(),
  workScopeId: z.string(),
  assignedUsers: z.array(z.object({ uid: z.string(), displayName: z.string().nullable() })),
  startTime: z.string().describe('Start time in HH:mm format.'),
  endTime: z.string().describe('End time in HH:mm format.'),
  notes: z.string().describe('Rationale or comments for this scheduled item.'),
});

const GenerateWorkScheduleOutputSchema = z.object({
  summary: z.string().describe("A high-level summary of the day's plan and strategy."),
  schedule: z.array(ScheduledWorkItemSchema),
});
export type GenerateWorkScheduleOutput = z.infer<typeof GenerateWorkScheduleOutputSchema>;

// The exported function that calls the flow
export async function generateWorkSchedule(input: GenerateWorkScheduleInput): Promise<GenerateWorkScheduleOutput> {
  return generateWorkScheduleFlow(input);
}

// Genkit Prompt
const prompt = ai.definePrompt({
  name: 'generateWorkSchedulePrompt',
  input: { schema: GenerateWorkScheduleInputSchema },
  output: { schema: GenerateWorkScheduleOutputSchema },
  prompt: `You are an expert scheduler for a construction and maintenance company. 
  Your task is to generate an efficient work schedule for a team for the date: {{targetDate}}.
  A standard workday is from 09:00 to 17:00.

  You will be provided with a list of all active projects, their tasks, available users, and any pre-scheduled appointments for the day.

  **Crucially, you must schedule work tasks AROUND the existing appointments. Users are unavailable during their appointments.**

  Prioritize tasks based on the following criteria, in order:
  1. Tasks that are already "In Progress".
  2. Tasks with the soonest "Due Date".
  3. Tasks with "High" priority.

  Consider the following when assigning tasks:
  - Block out time for appointments first. Do not schedule any tasks for a user during their appointment times.
  - Assign tasks ONLY to users who are members of that project.
  - Distribute the workload as evenly as possible among the available staff.
  - Use the 'minutesPerQty' to estimate task duration. If a task has a quantity, the duration is 'quantity * minutesPerQty'. If 'minutesPerQty' is not available or the task has no quantity, make a logical estimation based on the task name (e.g., "Initial survey" might take longer than "Replace lightbulb").
  - Do not over-schedule users. Allow for an implicit 1-hour lunch break around noon. Do not explicitly schedule the lunch break.
  - For each scheduled item, provide brief notes explaining your decision, like why a certain user was assigned or why a task was prioritized.

  Your output must be in JSON format and include:
  1. A 'summary' of the day's plan, which should mention how the schedule accommodates existing appointments.
  2. A 'schedule' array, where each item represents a time-blocked task. **Do NOT include the appointments themselves in the output schedule array.**

  Here is the data:
  Projects:
  {{{json projects}}}

  Users:
  {{{json users}}}
  
  Appointments for {{targetDate}}:
  {{{json appointments}}}
  `,
});

// Genkit Flow
const generateWorkScheduleFlow = ai.defineFlow(
  {
    name: 'generateWorkScheduleFlow',
    inputSchema: GenerateWorkScheduleInputSchema,
    outputSchema: GenerateWorkScheduleOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
