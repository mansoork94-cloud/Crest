'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function PurchaseRequestPage() {
  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Purchase Requests</h1>
      <Card>
        <CardHeader>
          <CardTitle>Purchase Request Management</CardTitle>
          <CardDescription>
            This section is for managing purchase requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Future purchase request management features will be available here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
