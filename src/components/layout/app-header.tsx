'use client';

import { SidebarTrigger } from '../ui/sidebar';
import { useAuth } from '@/firebase/auth/auth-provider';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Button } from '../ui/button';
import { LogOut, User } from 'lucide-react';
import { getAuth, signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from '../theme-toggle';
import Link from 'next/link';
import { useSidebar } from '../ui/sidebar';
import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Separator } from '../ui/separator';
import NotificationBell from './notification-bell';
import InstallAppButton from './install-app-button';

export default function AppHeader() {
  const { profile } = useAuth();
  const router = useRouter();
  const { open } = useSidebar();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    // Set initial date on mount to avoid hydration mismatch
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSignOut = () => {
    const auth = getAuth();
    signOut(auth).then(() => {
        router.push('/login');
    })
  }

  return (
    <header className="sticky top-0 z-50 flex h-12 items-center justify-between border-b bg-background px-4 sm:px-6 print:hidden">
        <div className="flex items-center gap-4">
            <SidebarTrigger className="md:hidden" />
            {!open && (
                <div className="hidden md:flex items-center gap-4">
                    <Link href="/" className="flex items-center gap-3">
                        <div className="bg-primary p-1.5 rounded-lg flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
                        </div>
                        <div>
                          <span className="font-headline text-2xl font-bold leading-none">Crest</span>
                        </div>
                    </Link>
                </div>
            )}
        </div>
        
        <div className="flex items-center gap-1 sm:gap-3">
            <div className="hidden sm:flex items-center gap-4 mr-2 border-r pr-4 border-dashed h-8">
                <div className="text-right min-w-[100px]">
                    <p className="font-headline text-base font-black leading-none">{now ? format(now, 'p') : '--:-- --'}</p>
                    <p className="text-[9px] font-black uppercase text-muted-foreground leading-none mt-1 tracking-tighter">{now ? format(now, 'EEE, MMM dd') : '---, --- --'}</p>
                </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2">
                <InstallAppButton />
                <ThemeToggle />
                <NotificationBell />
            </div>

            <Separator orientation="vertical" className="h-6 mx-1 opacity-50" />

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-8 w-8 rounded-full p-0 overflow-hidden border-2 border-transparent hover:border-primary/20 transition-all">
                        <Avatar className="h-full w-full">
                            <AvatarImage src={profile?.photoURL || ''} alt={profile?.displayName || 'User'} className="object-cover" />
                            <AvatarFallback className="text-xs font-black bg-primary/10 text-primary">
                                {profile?.displayName?.charAt(0).toUpperCase() || profile?.email?.charAt(0).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                        <div className="flex flex-col space-y-1">
                            <p className="text-sm font-bold leading-none">{profile?.displayName}</p>
                            <p className="text-xs leading-none text-muted-foreground truncate">
                                {profile?.email}
                            </p>
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/profile">
                        <User className="mr-2 h-4 w-4" />
                        <span className="font-medium">My Profile</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive cursor-pointer">
                        <LogOut className="mr-2 h-4 w-4" />
                        <span className="font-medium">Log out</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    </header>
  );
}
