'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useUser, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Employee, Client } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FolderKanban, Users, Briefcase, AlertTriangle, CheckCircle2, Hourglass, Building, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';

export default function DashboardPage() {
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const { user } = useUser();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000); // update every minute
    return () => clearInterval(timer);
  }, []);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const employeesCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'employees');
  }, [firestore, isAdmin]);
  const { data: employees, isLoading: isEmployeesLoading } = useCollection<Employee>(employeesCollection);
  
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'clients');
  }, [firestore, isAdmin]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isLoading = isProjectsLoading || isUserLoading || isUsersLoading || (isAdmin && isEmployeesLoading) || (isAdmin && isClientsLoading);

  const allTasks = projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.status === 'Done').length;
  const overdueTasks = allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done').length;
  const totalLoggedHours = allTasks.reduce((acc, t) => acc + t.loggedHours, 0);

  if (isLoading) {
    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-headline font-bold mb-6">Dashboard</h1>
            <div className="grid gap-6">
                <section>
                    <h2 className="text-xl font-headline font-semibold mb-4">
                        <Skeleton className="h-7 w-32" />
                    </h2>
                    <Card>
                        <div className="p-6 space-y-4">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                        </div>
                    </Card>
                </section>
                <section>
                    <h2 className="text-xl font-headline font-semibold mb-4">
                        <Skeleton className="h-7 w-32" />
                    </h2>
                    <Card>
                        <div className="p-6 space-y-4">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                        </div>
                    </Card>
                </section>
            </div>
        </div>
    )
  }

  return (
    <div>
        <h1 className="text-3xl font-headline font-bold mb-6">Dashboard</h1>
        
        <div className="grid gap-8">
            <section>
                <h2 className="text-xl font-headline font-semibold mb-4">Overview</h2>
                <Card>
                    <CardContent className="p-0">
                      <Table>
                        <TableBody>
                          <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><FolderKanban className="text-muted-foreground" /> Total Projects</div>
                            </TableCell>
                            <TableCell className="font-bold text-2xl">{projects?.length || 0}</TableCell>
                            <TableCell className="text-right">
                              <Link href="/projects" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">View projects <ArrowRight/></Link>
                            </TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><Users className="text-muted-foreground" /> Total Users</div>
                            </TableCell>
                            <TableCell className="font-bold text-2xl">{users?.length || 0}</TableCell>
                            <TableCell className="text-right">
                              <Link href="/users" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">Manage users <ArrowRight/></Link>
                            </TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><Briefcase className="text-muted-foreground" /> Total Employees</div>
                            </TableCell>
                            <TableCell className="font-bold text-2xl">{employees?.length || 0}</TableCell>
                            <TableCell className="text-right">
                              <Link href="/employees" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">Manage employees <ArrowRight/></Link>
                            </TableCell>
                          </TableRow>
                           <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><Building className="text-muted-foreground" /> Total Clients</div>
                            </TableCell>
                            <TableCell className="font-bold text-2xl">{clients?.length || 0}</TableCell>
                            <TableCell className="text-right">
                              <Link href="/clients" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">Manage clients <ArrowRight/></Link>
                            </TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </CardContent>
                </Card>
            </section>
            <section>
                <h2 className="text-xl font-headline font-semibold mb-4">Project Health</h2>
                <Card>
                  <CardContent className="p-0">
                    <Table>
                      <TableBody>
                        <TableRow>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-3"><CheckCircle2 className="text-muted-foreground" /> Total Tasks</div>
                            <p className="text-xs text-muted-foreground pl-9">{completedTasks} completed</p>
                          </TableCell>
                          <TableCell className="text-right font-bold text-2xl">{totalTasks}</TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-3"><Hourglass className="text-muted-foreground" /> Logged Hours</div>
                            <p className="text-xs text-muted-foreground pl-9">across all projects</p>
                          </TableCell>
                          <TableCell className="text-right font-bold text-2xl">{totalLoggedHours.toFixed(1)}</TableCell>
                        </TableRow>
                        <TableRow className={overdueTasks > 0 ? 'text-destructive' : ''}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-3"><AlertTriangle /> Overdue Tasks</div>
                            <p className="text-xs text-muted-foreground pl-9">across all projects</p>
                          </TableCell>
                          <TableCell className="text-right font-bold text-2xl">{overdueTasks}</TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
            </section>
        </div>
    </div>
  );
}
