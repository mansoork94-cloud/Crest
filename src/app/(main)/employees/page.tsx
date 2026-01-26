'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function EmployeesPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Employees</h1>
      <Card>
        <CardHeader>
          <CardTitle>Employee Management</CardTitle>
          <CardDescription>
            This section is for managing employees.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future employee management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
