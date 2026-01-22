'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export default function SettingsPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Settings</h1>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Application Settings</CardTitle>
            <CardDescription>
                General application settings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              This section is under construction.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Manage Job Titles</CardTitle>
            <CardDescription>
                Add, edit, or delete the job titles available for employees in your organization.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* You can add a quick stat here if you want */}
          </CardContent>
          <CardFooter>
            <Button asChild>
                <Link href="/settings/job-titles">
                    Manage Job Titles <ChevronRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
          </CardFooter>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Manage Projects</CardTitle>
                <CardDescription>
                    Create, edit, and delete all projects in the system.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-muted-foreground">Only administrators can edit or delete projects.</p>
            </CardContent>
            <CardFooter>
                <Button asChild>
                    <Link href="/settings/projects">
                        Manage Projects <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </CardFooter>
        </Card>
      </div>
    </div>
  );
}
