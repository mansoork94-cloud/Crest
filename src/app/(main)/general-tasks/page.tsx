'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function GeneralTasksPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">General Tasks</h1>
      <Card>
        <CardHeader>
          <CardTitle>General Task Management</CardTitle>
          <CardDescription>
            This section is for managing general tasks not assigned to a project.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future general task management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
