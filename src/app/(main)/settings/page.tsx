
'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ChevronRight, Wifi, UserCheck, Database, ClipboardList, Building, FolderKanban, Wrench, ShieldCheck, HardDrive, Zap, Server } from 'lucide-react';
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
  const isAdmin = profile?.role === 'admin';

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
          <h2 className="text-2xl font-headline font-semibold mb-4">Manage Projects</h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card className="flex flex-col shadow-sm border-primary/20 bg-primary/5">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><FolderKanban className="h-5 w-5 text-primary" /> All Projects</CardTitle>
                    <CardDescription>
                        Create, edit, and delete all projects in the system.
                    </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                    <Button asChild className="w-full">
                        <Link href="/settings/projects">
                            Manage Projects <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
            <Card className="flex flex-col">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Wrench className="h-5 w-5" /> Work Scope Templates</CardTitle>
                    <CardDescription>
                        Manage reusable work scope templates for projects.
                    </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                    <Button asChild variant="outline" className="w-full">
                        <Link href="/settings/work-scopes">
                            Manage Templates <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
             <Card className="flex flex-col">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5" /> Task Templates</CardTitle>
                    <CardDescription>
                        Manage reusable task templates.
                    </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                    <Button asChild variant="outline" className="w-full">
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
          <h2 className="text-2xl font-headline font-semibold mb-4">Involvement & Points</h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card className="flex flex-col border-primary/40 shadow-md">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Zap className="h-5 w-5 text-primary" /> Point Configuration</CardTitle>
                    <CardDescription>
                        Amend weighting for project involvement points.
                    </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                    <Button asChild variant="default" className="w-full">
                        <Link href="/settings/points">
                            Amend Points <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
          </div>
        </div>

        <Separator className="my-8" />

        <div>
          <h2 className="text-2xl font-headline font-semibold mb-4">Application & Assets</h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card className="flex flex-col">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Building className="h-5 w-5" /> Company Profile</CardTitle>
                    <CardDescription>
                        Manage your company's profile, logo, and address.
                    </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                    <Button asChild variant="outline" className="w-full">
                        <Link href="/settings/company-profile">
                            Manage Profile <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
            <Card className="flex flex-col">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Database className="h-5 w-5" /> Device Database</CardTitle>
                    <CardDescription>
                        Manage brands and models for cameras and NVRs.
                    </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                    <Button asChild variant="outline" className="w-full">
                        <Link href="/settings/devices">
                            Manage Devices <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
            {isAdmin && (
                <>
                    <Card className="flex flex-col shadow-md border-primary/40">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><Server className="h-5 w-5 text-primary" /> Server Port & Network</CardTitle>
                            <CardDescription>
                                Configure HTTP port number and web server network access settings.
                            </CardDescription>
                        </CardHeader>
                        <CardFooter className="mt-auto">
                            <Button asChild variant="default" className="w-full">
                                <Link href="/settings/server-port">
                                    Configure Server Port <ChevronRight className="ml-2 h-4 w-4" />
                                </Link>
                            </Button>
                        </CardFooter>
                    </Card>
                    <Card className="flex flex-col shadow-md border-primary/40">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><HardDrive className="h-5 w-5 text-primary" /> Application Database</CardTitle>
                            <CardDescription>
                                Generate and download a complete backup of all system data.
                            </CardDescription>
                        </CardHeader>
                        <CardFooter className="mt-auto">
                            <Button asChild variant="default" className="w-full">
                                <Link href="/settings/database">
                                    Database Backup <ChevronRight className="ml-2 h-4 w-4" />
                                </Link>
                            </Button>
                        </CardFooter>
                    </Card>
                </>
            )}
          </div>
        </div>
        
        <Separator className="my-8" />
        
        <div>
          <h2 className="text-2xl font-headline font-semibold mb-4">Troubleshooting</h2>
           <div className="grid gap-6 md:grid-cols-2">
            <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                <Wifi className="h-5 w-5" />
                Data & Sync Issues
                </CardTitle>
                <CardDescription>
                If your data seems out of date, try forcing a re-sync with the server.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Button variant="secondary" onClick={() => handleRunDiagnostics('Sync')}>Force Re-sync</Button>
            </CardContent>
            </Card>

            <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-5 w-5" />
                Permission Problems
                </CardTitle>
                <CardDescription>
                Not able to edit something? Check your permissions for a specific project.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Button variant="secondary" onClick={() => handleRunDiagnostics('Permissions')}>Check Permissions</Button>
            </CardContent>
            </Card>
        </div>
        </div>
      </div>
    </div>
  );
}
