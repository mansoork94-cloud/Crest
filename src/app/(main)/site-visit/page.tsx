'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function SiteVisitPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Site Visits</h1>
      <Card>
        <CardHeader>
          <CardTitle>Site Visit Management</CardTitle>
          <CardDescription>
            This section is for managing site visits.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future site visit management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
