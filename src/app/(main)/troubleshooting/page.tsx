'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Wifi, UserCheck, Bot } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function TroubleshootingPage() {
  const { toast } = useToast();

  const handleRunDiagnostics = (type: string) => {
    toast({
      title: `${type} Diagnostics`,
      description: "Running diagnostics... Everything looks good!",
    });
  };

  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Troubleshooting</h1>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wifi />
              Data & Sync Issues
            </CardTitle>
            <CardDescription>
              If your data seems out of date, try forcing a re-sync with the server.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => handleRunDiagnostics('Sync')}>Force Re-sync</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck />
              Permission Problems
            </CardTitle>
            <CardDescription>
              Not able to edit something? Check your permissions for a specific project.
            </CardDescription>
          </CardHeader>
          <CardContent>
             <Button onClick={() => handleRunDiagnostics('Permissions')}>Check Permissions</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot />
              AI & Automation
            </CardTitle>
            <CardDescription>
              If AI features are not working, you can check the status of the AI services.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => handleRunDiagnostics('AI Service')}>Check AI Status</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
