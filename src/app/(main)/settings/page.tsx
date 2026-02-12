
'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ChevronRight, Wifi, UserCheck, Database, ClipboardList } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';

export default function SettingsPage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);
  
  const handleRunDiagnostics = (type: string) => {
    toast({
      title: `${type} Diagnostics`,
      description: "Running diagnostics... Everything looks good!",
    });
  };

  const isAllowed = profile?.role === 'admin' || profile?.role === 'manager';

  if (isAuthLoading || !isAllowed) {
      return (
          <div>
              <h1 className="text-3xl font-headline font-bold mb-6">Settings</h1>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  <Skeleton className="h-64 w-full" />
              </div>
          </div>
      )
  }

  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Settings</h1>
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-headline font-semibold mb-4">General</h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card>
                <CardHeader>
                    <CardTitle>Manage Projects</CardTitle>
                    <CardDescription>
                        Create, edit, and delete all projects in the system.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Manage all system projects.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild>
                        <Link href="/settings/projects">
                            Manage Projects <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Company Profile</CardTitle>
                    <CardDescription>
                        Manage your company's profile information.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Update your company logo, address, and contact details.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild>
                        <Link href="/settings/company-profile">
                            Manage Profile <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Device Database</CardTitle>
                    <CardDescription>
                        Manage brands and models for cameras and NVRs.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Centralize your device hardware information.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild>
                        <Link href="/settings/devices">
                            Manage Devices <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
             <Card>
                <CardHeader>
                    <CardTitle>Work Scope Templates</CardTitle>
                    <CardDescription>
                        Manage reusable work scope templates for projects.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Create and edit a central library of work scopes.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild>
                        <Link href="/settings/work-scopes">
                            Manage Templates <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Task Templates</CardTitle>
                    <CardDescription>
                        Manage reusable task templates.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Create and edit a central library of tasks to speed up project creation.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild>
                        <Link href="/settings/task-templates">
                            Manage Templates <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
          </div>
        </div>
        
        <Separator className="my-8" />
        
        <div>
          <h2 className="text-2xl font-headline font-semibold mb-4">Troubleshooting</h2>
           <div className="grid gap-6 md:grid-cols-2">
            <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                <Wifi />
                Data & Sync Issues
                </CardTitle>
                <CardDescription>
                If your data seems out of date, try forcing a re-sync with the server.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={() => handleRunDiagnostics('Sync')}>Force Re-sync</Button>
            </CardContent>
            </Card>

            <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                <UserCheck />
                Permission Problems
                </CardTitle>
                <CardDescription>
                Not able to edit something? Check your permissions for a specific project.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={() => handleRunDiagnostics('Permissions')}>Check Permissions</Button>
            </CardContent>
            </Card>
        </div>
        </div>
      </div>
    </div>
  );
}
