'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/layout/page-hero-banner";

export default function EmployeesPage() {
  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Employees"
        subtitle="Manage employee profiles, HR records, and department assignments."
      />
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
