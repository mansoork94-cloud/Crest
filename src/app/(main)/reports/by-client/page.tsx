'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function ReportByClientPage() {
    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports">
                    <ArrowLeft />
                    Back to Reports
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <CardTitle>Report by Client</CardTitle>
                    <CardDescription>This report is under construction.</CardDescription>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">This feature will be available soon.</p>
                </CardContent>
            </Card>
        </div>
    );
}
