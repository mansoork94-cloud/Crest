'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function EmployeesPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Employees</h1>
      <Card>
        <CardHeader>
          <CardTitle>Employee Management</CardTitle>
          <CardDescription>
            This section is under construction.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Functionality for managing employees will be available here soon.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
