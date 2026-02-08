'use client';

import { SidebarTrigger, useSidebar } from '../ui/sidebar';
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
import { LogOut, User, Maximize, Minimize } from 'lucide-react';
import { getAuth, signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from '../theme-toggle';
import Link from 'next/link';

export default function AppHeader() {
  const { profile } = useAuth();
  const { open, toggleSidebar } = useSidebar();
  const router = useRouter();

  const handleSignOut = () => {
    const auth = getAuth();
    signOut(auth).then(() => {
        router.push('/login');
    })
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 sm:px-6 print:hidden">
        <div className="flex items-center gap-2">
            <SidebarTrigger className="md:hidden" />
            <Button variant="ghost" size="icon" onClick={toggleSidebar} className="hidden md:flex">
                {open ? <Minimize /> : <Maximize />}
                <span className="sr-only">Toggle Fullscreen</span>
            </Button>
        </div>
        <div className="flex items-center gap-4">
            <ThemeToggle />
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
