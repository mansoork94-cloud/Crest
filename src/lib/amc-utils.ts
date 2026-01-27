import { add, intervalToDuration, isBefore, isEqual } from 'date-fns';
import type { PPMVisit } from './types';

export function generatePpmSchedules(startDate: string, endDate: string, ppmFrequency: number): Omit<PPMVisit, 'id' | 'completionDate' | 'technicianName' | 'reportUrl' | 'notes'>[] {
  if (!startDate || !endDate || !ppmFrequency || ppmFrequency <= 0) {
    return [];
  }

  const start = new Date(startDate);
  const end = new Date(endDate);

  if (isBefore(end, start)) {
    return [];
  }

  const visits: Omit<PPMVisit, 'id'>[] = [];
  
  if (ppmFrequency >= 12) { // Monthly or more
    const interval = Math.max(1, Math.floor(12 / ppmFrequency));
    let currentDate = start;
    while (isBefore(currentDate, end) || isEqual(currentDate, end)) {
        visits.push({
            scheduledDate: currentDate.toISOString().split('T')[0],
            status: 'Scheduled',
        });
        currentDate = add(currentDate, { months: interval });
    }
  } else { // Less than 12 times a year (e.g., quarterly)
    const interval = Math.floor(12 / ppmFrequency);
    let currentDate = start;
    while (isBefore(currentDate, end) || isEqual(currentDate, end)) {
        visits.push({
            scheduledDate: currentDate.toISOString().split('T')[0],
            status: 'Scheduled',
        });
        currentDate = add(currentDate, { months: interval });
    }
  }

  return visits;
}
