'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function SiteDetailsPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Site Details</h1>
      <Card>
        <CardHeader>
          <CardTitle>Site Details Management</CardTitle>
          <CardDescription>
            This section is for managing site details.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future site details management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
