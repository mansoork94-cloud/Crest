'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';

export default function ReportsPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>
      <Card>
        <CardHeader>
          <CardTitle>Reports Dashboard</CardTitle>
          <CardDescription>
            This section is under construction.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <p className="text-muted-foreground">
                Come back later to see your project reports.
            </p>
        </CardContent>
      </Card>
    </div>
  );
}
