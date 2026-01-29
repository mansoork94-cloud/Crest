import { add, isBefore, isEqual, differenceInDays } from 'date-fns';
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
  
  const totalDurationDays = differenceInDays(end, start);

  if (totalDurationDays < 0) return [];

  // If the contract is for a single day, schedule one visit.
  if (totalDurationDays === 0) {
    return [{ scheduledDate: start.toISOString().split('T')[0], status: 'Scheduled' }];
  }

  // Calculate total number of visits based on the contract duration and yearly frequency
  const numberOfYears = totalDurationDays / 365.25;
  const totalVisits = Math.round(ppmFrequency * numberOfYears);

  if (totalVisits <= 0) {
      return [];
  }
  
  const visits: Omit<PPMVisit, 'id' | 'completionDate' | 'technicianName' | 'reportUrl' | 'notes'>[] = [];

  for (let i = 0; i < totalVisits; i++) {
      // Distribute visits evenly across the contract duration
      const progress = totalVisits === 1 ? 0 : i / (totalVisits - 1);
      const daysToAdd = Math.round(totalDurationDays * progress);
      const visitDate = add(start, { days: daysToAdd });
      
      visits.push({
          scheduledDate: visitDate.toISOString().split('T')[0],
          status: 'Scheduled',
      });
  }

  return visits;
}
