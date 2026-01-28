'use client';

import { useState, useTransition, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useProjects } from '@/context/projects-context';
import type { UserProfile, Appointment } from '@/lib/types';
import { getAiGeneratedSchedule } from '@/app/actions';
import type { GenerateWorkScheduleOutput } from '@/ai/flows/generate-work-schedule';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { BrainCircuit, Sparkles, User, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type ScheduleResult = GenerateWorkScheduleOutput | { error: string } | null;

export default function AiSchedulePage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const [isPending, startTransition] = useTransition();
  const [schedule, setSchedule] = useState<ScheduleResult>(null);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
  const { data: allAppointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && !isManagerOrAdmin) {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, isManagerOrAdmin, router]);

  const handleGenerateSchedule = () => {
    startTransition(async () => {
      if (!projects || !allUsers || !allAppointments) return;
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const targetDate = tomorrow.toISOString().split('T')[0];
      
      const targetDateAppointments = allAppointments.filter(appt => appt.date === targetDate && appt.status !== 'attended' && appt.status !== 'postponed');

      const result = await getAiGeneratedSchedule(projects, allUsers, targetDateAppointments, targetDate);
      setSchedule(result);
    });
  };

  const isLoading = isAuthLoading || isProjectsLoading || isUsersLoading || isAppointmentsLoading;
  
  const scheduleData = schedule && 'schedule' in schedule ? schedule : null;

  const sortedSchedule = useMemo(() => {
    if (!scheduleData) return [];
    return [...scheduleData.schedule].sort((a, b) => a.projectName.localeCompare(b.projectName));
  }, [scheduleData]);

  if (isLoading || !isManagerOrAdmin) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-10 w-36" />
        </div>
        <Card>
            <CardHeader><Skeleton className="h-7 w-36" /></CardHeader>
            <CardContent><Skeleton className="h-48 w-full" /></CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
        <div>
          <h1 className="text-3xl font-headline font-bold flex items-center gap-2">
            <BrainCircuit /> AI-Powered Schedule
          </h1>
          <p className="text-muted-foreground mt-1">
            Generate an optimized work schedule for the next day.
          </p>
        </div>
        <Button onClick={handleGenerateSchedule} disabled={isPending}>
          <Sparkles className="mr-2" />
          {isPending ? 'Generating...' : "Generate Next Day's Schedule"}
        </Button>
      </div>
      
      {isPending && (
         <Card>
            <CardHeader>
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-64 mt-2" />
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
        </Card>
      )}

      {scheduleData && (
        <Card>
            <CardHeader>
                <CardTitle>Generated Schedule for {format(new Date(new Date().setDate(new Date().getDate() + 1)), 'EEEE, MMMM do')}</CardTitle>
                <CardDescription>{scheduleData.summary}</CardDescription>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-[120px]">Time</TableHead>
                            <TableHead>Task</TableHead>
                            <TableHead>Project</TableHead>
                            <TableHead>Assigned To</TableHead>
                            <TableHead>Notes</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sortedSchedule.length > 0 ? (
                            sortedSchedule.map((item, index) => (
                                <TableRow key={`${item.taskId}-${index}`}>
                                    <TableCell className="font-mono text-sm">
                                        <div className="flex items-center gap-2">
                                            <Clock className="h-4 w-4 text-muted-foreground" />
                                            <span>{item.startTime} - {item.endTime}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="font-medium">{item.taskName}</TableCell>
                                    <TableCell>{item.projectName}</TableCell>
                                    <TableCell>
                                        <div className="flex items-center -space-x-2">
                                            <TooltipProvider>
                                                {item.assignedUsers.map(user => (
                                                    <Tooltip key={user.uid}>
                                                        <TooltipTrigger>
                                                            <Avatar className="h-8 w-8 border-2 border-background">
                                                                <AvatarFallback>
                                                                    {user.displayName?.charAt(0) || '?'}
                                                                </AvatarFallback>
                                                            </Avatar>
                                                        </TooltipTrigger>
                                                        <TooltipContent>
                                                            <p>{user.displayName}</p>
                                                        </TooltipContent>
                                                    </Tooltip>
                                                ))}
                                            </TooltipProvider>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">{item.notes}</TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center h-24">
                                    No tasks could be scheduled for the next day.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      )}
      
      {schedule && 'error' in schedule && (
        <Card className="border-destructive">
            <CardHeader>
                <CardTitle className="text-destructive">Error Generating Schedule</CardTitle>
                <CardDescription>{schedule.error}</CardDescription>
            </CardHeader>
        </Card>
      )}

      {!schedule && !isPending && (
         <Card className="border-dashed">
            <CardContent className="p-6 text-center">
                 <p className="text-muted-foreground">Click the button to generate a schedule.</p>
            </CardContent>
        </Card>
      )}
    </div>
  );
}
