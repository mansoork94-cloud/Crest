import { add, isBefore, isEqual } from 'date-fns';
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

  const visits: Omit<PPMVisit, 'id' | 'completionDate' | 'technicianName' | 'reportUrl' | 'notes'>[] = [];
  
  // Calculate interval in days. Using 365.25 for an average year including leap years.
  // We use Math.max(1, ...) to ensure the interval is at least 1 day to prevent infinite loops for very high frequencies.
  const intervalDays = Math.max(1, Math.floor(365.25 / ppmFrequency));

  let currentDate = start;
  while (isBefore(currentDate, end) || isEqual(currentDate, end)) {
      visits.push({
          scheduledDate: currentDate.toISOString().split('T')[0],
          status: 'Scheduled',
      });
      currentDate = add(currentDate, { days: intervalDays });
  }

  return visits;
}
