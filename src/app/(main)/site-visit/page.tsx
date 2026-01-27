'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle } from "lucide-react";
import Link from "next/link";

export default function SiteVisitPage() {
  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Site Visits</h1>
        <Button asChild>
          <Link href="/site-visit/new">
            <PlusCircle />
            Create Site Visit
          </Link>
        </Button>
      </div>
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
