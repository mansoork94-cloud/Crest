'use client';

import { useAuth } from "@/firebase/auth/auth-provider";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  // Find the correct placeholder image from the JSON data
  const authBg = PlaceHolderImages.find(p => p.id === 'auth-background');

  useEffect(() => {
    if (!isLoading && user) {
      router.push('/dashboard');
    }
  }, [user, isLoading, router]);
  
  if (isLoading || user) {
      return (
          <div className="flex h-screen w-screen items-center justify-center">
              <p>Loading...</p>
          </div>
      );
  }

  return (
    <div className="min-h-screen w-full lg:grid lg:grid-cols-2">
      <div className="relative hidden h-full flex-col bg-muted p-10 text-white lg:flex border-r">
          <div className="absolute inset-0 bg-zinc-900" />
          {authBg && (
            <Image
                src={authBg.imageUrl}
                alt={authBg.description}
                fill
                className="object-cover opacity-20"
                data-ai-hint={authBg.imageHint}
                priority
            />
          )}
          <div className="relative z-20 flex items-center text-lg font-medium font-headline">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 h-6 w-6"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            Crest
          </div>
           <div className="relative z-20 mt-auto">
            <blockquote className="space-y-2">
                <p className="text-lg">
                &ldquo;This platform has streamlined our entire project management workflow, from start to finish. It's an indispensable tool for our team.&rdquo;
                </p>
                <footer className="text-sm">Elias Bauer, Project Manager</footer>
            </blockquote>
           </div>
      </div>
      <div className="flex items-center justify-center py-12">
        <div className="mx-auto w-full max-w-sm">
            {children}
        </div>
      </div>
    </div>
  );
}
