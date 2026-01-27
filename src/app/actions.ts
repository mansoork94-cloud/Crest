'use server';

import type { Task } from '@/lib/types';
import { generateDailySummary, type GenerateDailySummaryOutput } from '@/ai/flows/generate-daily-summary';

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
