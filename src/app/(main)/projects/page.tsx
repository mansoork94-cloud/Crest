import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';

export default function ProjectsPage() {
  return (
    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm m-6">
      <div className="flex flex-col items-center gap-1 text-center p-4">
        <h3 className="text-2xl font-bold tracking-tight font-headline">
          You have no projects
        </h3>
        <p className="text-sm text-muted-foreground">
          Get started by creating a new project.
        </p>
        <Button className="mt-4">
          <PlusCircle />
          Create Project
        </Button>
      </div>
    </div>
  );
}
