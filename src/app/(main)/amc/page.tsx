'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle } from "lucide-react";

export default function AmcPage() {
  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">AMC</h1>
        <Button>
            <PlusCircle />
            Create AMC
        </Button>
      </div>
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
