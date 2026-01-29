'use server';

import type { Task, Project, UserProfile, Appointment } from '@/lib/types';
import { generateDailySummary, type GenerateDailySummaryOutput } from '@/ai/flows/generate-daily-summary';


export async function getDailySummary(
  tasks: Task[],
  projectName: string
): Promise<GenerateDailySummaryOutput | { error: string }> {
  try {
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
