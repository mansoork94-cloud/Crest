'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function AmcPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">AMC</h1>
      <Card>
        <CardHeader>
          <CardTitle>AMC Management</CardTitle>
          <CardDescription>
            This section is for managing Annual Maintenance Contracts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future AMC management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
