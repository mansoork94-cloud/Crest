'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function ManageTaskTemplatesPage() {
  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/settings">
                <ArrowLeft />
                Back to Settings
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle>Feature Removed</CardTitle>
                <CardDescription>This feature has been removed by the user.</CardDescription>
            </CardHeader>
        </Card>
    </div>
  )
}
