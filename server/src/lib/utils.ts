import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Formats a 24-hour time string (HH:mm) to a 12-hour AM/PM format.
 * @param timeStr The time string in HH:mm format.
 * @returns A formatted string like "9:00 AM" or "5:30 PM".
 */
export function formatTime12h(timeStr?: string) {
  if (!timeStr) return '';
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  
  if (isNaN(hours)) return timeStr;
  
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // the hour '0' should be '12'
  
  return `${hours}:${minutes} ${ampm}`;
}

/**
 * Formats decimal hours into an HH:mm string.
 * @param decimalHours The duration in decimal hours (e.g., 1.5)
 * @returns A string in HH:mm format (e.g., "01:30")
 */
export function formatDurationHHMM(decimalHours: number) {
  if (isNaN(decimalHours) || decimalHours < 0) return '00:00';
  const totalMinutes = Math.round(decimalHours * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}
