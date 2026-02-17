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
  const [now, setNow] = useState(new Date());

  useEffect(() => {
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
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 sm:px-6 print:hidden">
        <div className="flex items-center gap-4">
            <SidebarTrigger className="md:hidden" />
            {!open && (
                <div className="hidden md:flex items-center gap-4">
                    <Link href="/" className="flex items-center gap-3">
                        <div className="bg-primary p-2 rounded-lg flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
                        </div>
                        <div>
                          <span className="font-headline text-[2.7rem] font-bold leading-none">Crest</span>
                          <p className="text-xs text-muted-foreground tracking-widest">PROJECT MANAGMENT SOLUTIONS</p>
                        </div>
                    </Link>
                </div>
            )}
        </div>
        <div className="flex items-center gap-4">
            {!open && (
                <div className="hidden md:flex items-center gap-4">
                    <div>
                        <p className="font-headline text-3xl font-bold text-right">{format(now, 'p')}</p>
                        <p className="text-muted-foreground text-right">{format(now, 'PPP')}</p>
                    </div>
                </div>
            )}
            <InstallAppButton />
            <ThemeToggle />
            <NotificationBell />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                        <Avatar className="h-8 w-8">
                            <AvatarImage src={profile?.photoURL || ''} alt={profile?.displayName || 'User'} />
                            <AvatarFallback>
                                {profile?.displayName?.charAt(0).toUpperCase() || profile?.email?.charAt(0).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                        <div className="flex flex-col space-y-1">
                            <p className="text-sm font-medium leading-none">{profile?.displayName}</p>
                            <p className="text-xs leading-none text-muted-foreground">
                                {profile?.email}
                            </p>
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/profile">
                        <User className="mr-2 h-4 w-4" />
                        <span>My Profile</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut}>
                        <LogOut className="mr-2 h-4 w-4" />
                        <span>Log out</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    </header>
  );
}