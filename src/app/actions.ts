'use server';

import type { Task, Project, UserProfile, Appointment } from '@/lib/types';
import { generateDailySummary, type GenerateDailySummaryOutput } from '@/ai/flows/generate-daily-summary';
import { generateWorkSchedule, type GenerateWorkScheduleInput, type GenerateWorkScheduleOutput } from '@/ai/flows/generate-work-schedule';


export async function getDailySummary(
  tasks: Task[],
  projectName: string
): Promise<GenerateDailySummaryOutput | { error: string }> {
  try {
    // The Task type from `@/lib/types` no longer has `workLogs` or `loggedHours`,
    // so we can pass them directly to the flow which has an updated schema.
    const result = await generateDailySummary({
      tasks,
      projectName: projectName,
    });
    return result;
  } catch (e: any) {
    console.error(e);
    return { error: 'An unexpected error occurred while generating the summary.' };
  }
}

export async function getAiGeneratedSchedule(
  projects: Project[],
  users: UserProfile[],
  appointments: Appointment[],
  targetDate: string
): Promise<GenerateWorkScheduleOutput | { error: string }> {
   try {
    const flowInput: GenerateWorkScheduleInput = {
      projects: projects.map(p => ({
        id: p.id,
        name: p.name,
        members: p.members.map(m => ({ uid: m.uid, displayName: m.displayName })),
        workScopes: p.workScopes.map(ws => ({
          id: ws.id,
          name: ws.name,
          tasks: ws.tasks.map(t => ({
            id: t.id,
            name: t.name,
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate,
            minutesPerQty: t.minutesPerQty,
            quantity: t.quantity ?? undefined,
            quantityDone: t.quantityDone ?? undefined,
          }))
        }))
      })),
      users: users.map(u => ({
        uid: u.uid,
        displayName: u.displayName,
        role: u.role,
        jobTitle: u.jobTitle,
      })),
      appointments: appointments.map(a => ({
        title: a.title,
        date: a.date,
        time: a.time,
        members: a.members.map(m => ({
            uid: m.uid,
            displayName: m.displayName,
        }))
      })),
      targetDate,
    };
    const result = await generateWorkSchedule(flowInput);
    return result;
  } catch (e: any) {
    console.error('Error in getAiGeneratedSchedule action:', e);
    return { error: 'An unexpected error occurred while generating the AI schedule.' };
  }
}
