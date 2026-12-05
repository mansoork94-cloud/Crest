'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useState, useEffect } from 'react';
import { useAuth } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Server, Network, Save, Loader2, RefreshCw, CheckCircle2, ShieldAlert, Terminal } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function ServerPortPage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();

  const [port, setPort] = useState<string>('9002');
  const [currentPort, setCurrentPort] = useState<string>('9002');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSavedSuccess, setIsSavedSuccess] = useState<boolean>(false);

  const isAdmin = profile?.role === 'admin';

  const fetchPort = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/settings/server-port');
      const data = await res.json();
      if (data.port) {
        setPort(data.port.toString());
        setCurrentPort(data.port.toString());
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to fetch current server port configuration.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      fetchPort();
    }
  }, [isAdmin]);

  const handleSavePort = async (e: React.FormEvent) => {
    e.preventDefault();

    const numericPort = parseInt(port, 10);
    if (isNaN(numericPort) || numericPort < 1 || numericPort > 65535) {
      toast({
        variant: 'destructive',
        title: 'Invalid Port',
        description: 'Please enter a valid port number between 1 and 65535.',
      });
      return;
    }

    setIsSaving(true);
    setIsSavedSuccess(false);

    try {
      const res = await fetch('/api/settings/server-port', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ port: numericPort }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to update server port.');
      }

      setCurrentPort(numericPort.toString());
      setIsSavedSuccess(true);
      toast({
        title: 'Port Updated Successfully',
        description: `Server port updated to ${numericPort} in configuration.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err.message || 'Could not write port setting to .env file.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin && !isAuthLoading) {
    return (
      <div className="p-8 text-center">
        <ShieldAlert className="h-12 w-12 text-destructive mx-auto mb-4" />
        <h1 className="text-xl font-bold">Access Denied</h1>
        <p className="text-muted-foreground">Only system administrators can configure server network settings.</p>
        <Button asChild className="mt-4" variant="link">
          <Link href="/settings">Back to Settings</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Server Port & Network"
        subtitle="Configure the HTTP port number and local network access used by the CREST web server."
        badge={`Port ${currentPort}`}
        icon={<Server className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            asChild
            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
          >
            <Link href="/settings">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Settings
            </Link>
          </Button>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 bg-emerald-50 rounded-xl flex items-center justify-center text-[#2e5b3e]">
              <Network className="h-4.5 w-4.5" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-[#2e5b3e]">Server Port &amp; Network Configuration</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Configure the HTTP port number used by the CREST web server.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-4">
          {isLoading ? (
            <div className="flex justify-center items-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <form onSubmit={handleSavePort} className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="port-input" className="font-bold">
                    Server HTTP Port Number
                  </Label>
                  <Input
                    id="port-input"
                    type="number"
                    min="1"
                    max="65535"
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                    placeholder="e.g. 9002"
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Standard local dev port is <code className="bg-muted px-1 py-0.5 rounded">9002</code>.
                  </p>
                </div>

                <div className="space-y-2 bg-muted/40 p-3 rounded-lg border">
                  <Label className="text-xs font-bold uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                    <Network className="h-3.5 w-3.5 text-primary" /> Current Web Server Address
                  </Label>
                  <p className="text-sm font-mono font-bold text-foreground">
                    http://localhost:{currentPort}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Network IP: <code className="bg-muted px-1 py-0.5 rounded">http://&lt;your-ip&gt;:{currentPort}</code>
                  </p>
                </div>
              </div>

              {isSavedSuccess && (
                <Alert className="border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertTitle className="font-bold">Configuration Saved</AlertTitle>
                  <AlertDescription className="text-xs">
                    The port has been saved to <code className="bg-muted px-1 rounded">.env</code>. To apply changes to a running server, restart the server process.
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex gap-3 pt-2">
                <Button type="submit" disabled={isSaving} className="gap-2">
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Server Port
                </Button>
                <Button type="button" variant="outline" onClick={fetchPort} disabled={isSaving} className="gap-2">
                  <RefreshCw className="h-4 w-4" /> Reset
                </Button>
              </div>
            </form>
          )}

          <div className="border-t pt-6 space-y-4">
            <h3 className="text-sm font-headline font-bold flex items-center gap-2">
              <Terminal className="h-4 w-4 text-primary" /> CLI & Batch File Port Configuration
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              You can also change the port at any time directly from Windows without opening the web browser by double-clicking:
            </p>
            <div className="bg-muted p-3 rounded-md font-mono text-xs space-y-1">
              <p><strong className="text-foreground">Root Directory:</strong> <span className="text-primary">configure-port.bat</span></p>
              <p><strong className="text-foreground">Scripts Directory:</strong> <span className="text-primary">scripts\configure_server.bat</span></p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="bg-muted/10 border-t py-3 flex justify-between text-xs text-muted-foreground">
          <span>CREST Server Port Manager</span>
          <span>Config File: .env</span>
        </CardFooter>
      </Card>
    </div>
  );
}
