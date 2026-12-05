'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/layout/page-hero-banner";
import { Users } from "lucide-react";

export default function EmployeesPage() {
  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Employees"
        subtitle="Manage employee profiles, HR records, and department assignments."
        icon={<Users className="h-5 w-5" />}
      />
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <CardTitle className="text-base font-bold text-gray-900">Employee Management</CardTitle>
          <CardDescription className="text-xs text-gray-500">
            This section is for managing employees.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          <p className="text-sm text-muted-foreground">
            Future employee management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
