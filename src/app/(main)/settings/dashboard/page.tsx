'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { DashboardSettings } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

type SettingsKeys = keyof DashboardSettings;

const dashboardItems: { key: SettingsKeys, label: string, description: string }[] = [
    { key: 'showTotalProjects', label: 'Total Projects Card', description: 'Shows a card with the total number of projects.'},
    { key: 'showClients', label: 'Clients Card', description: 'Shows a card with the total number of clients.'},
    { key: 'showOverdueTasks', label: 'Overdue Tasks Card', description: 'Shows a card with the count of overdue tasks.'},
    { key: 'showOpenTickets', label: 'Open Tickets Card', description: 'Shows a card with the number of open tickets.'},
    { key: 'showHoursLogged', label: 'Hours Logged Card', description: 'Shows a card with the total hours logged.'},
    { key: 'showRecentActivity', label: 'Recent Activity', description: 'Shows a feed of recent system activities.'},
    { key: 'showUpcomingSchedule', label: 'Upcoming Schedule', description: 'Shows a list of upcoming scheduled items.'},
    { key: 'showActiveProjects', label: 'Active Projects Table', description: 'Shows a table of active projects.'},
    { key: 'showAllTickets', label: 'Tickets Table', description: 'Shows a table of the most recent tickets.'},
];


export default function DashboardSettingsPage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [settings, setSettings] = useState<DashboardSettings>({});
  const [isSaving, setIsSaving] = useState(false);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && !isManagerOrAdmin) {
      router.push('/dashboard');
    }
  }, [isManagerOrAdmin, isAuthLoading, router]);

  useEffect(() => {
    if (profile?.dashboardSettings) {
        // Initialize with default true if a setting is undefined
        const initialSettings: DashboardSettings = {};
        for (const item of dashboardItems) {
            initialSettings[item.key] = profile.dashboardSettings[item.key] ?? true;
        }
        setSettings(initialSettings);
    } else {
        const defaultSettings: DashboardSettings = {};
        dashboardItems.forEach(item => defaultSettings[item.key] = true);
        setSettings(defaultSettings);
    }
  }, [profile]);

  const handleToggle = (key: SettingsKeys) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSaveChanges = () => {
    if (!firestore || !profile) return;
    setIsSaving(true);
    const userDocRef = doc(firestore, 'users', profile.uid);

    updateDocumentNonBlocking(userDocRef, { dashboardSettings: settings });
    setProfile({ ...profile, dashboardSettings: settings });

    toast({
        title: 'Settings Saved',
        description: 'Your dashboard preferences have been updated.',
    });
    setIsSaving(false);
  };
  
  if (isAuthLoading || !isManagerOrAdmin) {
    return <Skeleton className="h-screen w-full" />;
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/settings">
                <ArrowLeft />
                Back to Settings
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle>Dashboard Layout</CardTitle>
                <CardDescription>Choose which widgets to display on your dashboard.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {dashboardItems.map(({ key, label, description }) => (
                    <div key={key} className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label htmlFor={key} className="text-base">{label}</Label>
                            <p className="text-sm text-muted-foreground">{description}</p>
                        </div>
                        <Switch
                            id={key}
                            checked={settings[key]}
                            onCheckedChange={() => handleToggle(key)}
                        />
                    </div>
                ))}
            </CardContent>
            <CardFooter>
                 <Button onClick={handleSaveChanges} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
            </CardFooter>
        </Card>
    </div>
  );
}
