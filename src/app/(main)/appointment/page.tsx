'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function AppointmentPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Appointments</h1>
      <Card>
        <CardHeader>
          <CardTitle>Appointment Management</CardTitle>
          <CardDescription>
            This section is for managing appointments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future appointment management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
