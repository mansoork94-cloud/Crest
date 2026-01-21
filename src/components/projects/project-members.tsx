'use client';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import type { UserProfile } from '@/lib/types';
import { collection, query, where, documentId } from 'firebase/firestore';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';

interface ProjectMembersProps {
    memberIds: string[];
}

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}


export default function ProjectMembers({ memberIds }: ProjectMembersProps) {
    const firestore = useFirestore();

    const usersQuery = useMemoFirebase(() => {
        if (!firestore || memberIds.length === 0) return null;
        // Firestore 'in' queries are limited to 30 items. 
        // For larger teams, this would need pagination or a different approach.
        return query(collection(firestore, 'users'), where(documentId(), 'in', memberIds.slice(0, 30)));
    }, [firestore, memberIds]);

    const { data: members, isLoading } = useCollection<UserProfile>(usersQuery);

    if (isLoading) {
        return (
            <div className="flex -space-x-2 overflow-hidden">
                {memberIds.map(id => <Skeleton key={id} className="h-10 w-10 rounded-full border-2 border-card" />)}
            </div>
        )
    }

    return (
        <TooltipProvider>
            <div className="flex -space-x-2 overflow-hidden">
                {members?.map(member => (
                    <Tooltip key={member.id}>
                        <TooltipTrigger asChild>
                            <Avatar className="border-2 border-card">
                                <AvatarFallback>
                                    {getInitials(member.firstName, member.lastName)}
                                </AvatarFallback>
                            </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p className="font-semibold">{member.firstName} {member.lastName}</p>
                            <p className="text-sm text-muted-foreground">{member.email}</p>
                        </TooltipContent>
                    </Tooltip>
                ))}
            </div>
        </TooltipProvider>
    )
}
