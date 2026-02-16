'use client';

import { useEffect, useState, ChangeEvent, FormEvent, useMemo } from 'react';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Bell } from 'lucide-react';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getAuth, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { Separator } from '@/components/ui/separator';
import { UserGender, type Client } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isSubscribed, subscribeToPushNotifications } from '@/lib/notification-utils';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const genders: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];


export default function ProfilePage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isNotificationEnabled, setIsNotificationEnabled] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const clientDocRef = useMemoFirebase(() => {
    if (!firestore || !profile || profile.role !== 'client' || !profile.clientId) {
      return null;
    }
    return doc(firestore, 'clients', profile.clientId);
  }, [firestore, profile]);
  const { data: client, isLoading: isClientLoading } = useDoc<Client>(clientDocRef);

  const isDirty = useMemo(() => {
    if (!profile) return false;
    if (currentPassword || newPassword || confirmPassword) return true;
    return (
      firstName !== (profile.firstName || '') ||
      lastName !== (profile.lastName || '') ||
      photoURL !== (profile.photoURL || '') ||
      phoneNumber !== (profile.phoneNumber || '') ||
      emiratesId !== (profile.emiratesId || '') ||
      dateOfBirth !== (profile.dateOfBirth || '') ||
      gender !== (profile.gender || '')
    );
  }, [firstName, lastName, photoURL, phoneNumber, emiratesId, dateOfBirth, gender, profile, currentPassword, newPassword, confirmPassword]);

  useLeavePrompt(isDirty);

  useEffect(() => {
    isSubscribed().then(setIsNotificationEnabled);
  }, []);

  useEffect(() => {
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setPhotoURL(profile.photoURL || '');
      setPhoneNumber(profile.phoneNumber || '');
      setEmiratesId(profile.emiratesId || '');
      setDateOfBirth(profile.dateOfBirth || '');
      setGender(profile.gender || '');
    }
  }, [profile]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 250 * 1024) { // 250KB limit
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: 'Please upload an image smaller than 250KB.',
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setPhotoURL(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveChanges = async () => {
    if (!firestore || !profile) return;
    setIsSaving(true);
    const userDocRef = doc(firestore, 'users', profile.uid);
    try {
      const displayName = `${firstName} ${lastName}`.trim();
      const dataToUpdate = {
        firstName,
        lastName,
        displayName,
        photoURL,
        phoneNumber,
        emiratesId,
        dateOfBirth,
        gender: gender || null,
        updatedAt: new Date().toISOString(),
      };
      await updateDoc(userDocRef, dataToUpdate);

      // Update profile in auth context
      const updatedProfile = { ...profile, ...dataToUpdate };
      setProfile(updatedProfile);

      toast({
        title: 'Profile Updated',
        description: 'Your details have been successfully saved.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: error.message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Passwords do not match',
        description: 'Please ensure your new password and confirmation match.',
      });
      return;
    }
    if (newPassword.length < 6) {
        toast({
            variant: 'destructive',
            title: 'Password too weak',
            description: 'The new password must be at least 6 characters long.',
        });
        return;
    }
    if (!profile || !profile.email) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not find user information.',
        });
        return;
    }

    setIsChangingPassword(true);
    const auth = getAuth();
    const user = auth.currentUser;

    if (user) {
        const credential = EmailAuthProvider.credential(user.email!, currentPassword);
        try {
            await reauthenticateWithCredential(user, credential);
            await updatePassword(user, newPassword);
            toast({
                title: 'Password Changed',
                description: 'Your password has been updated successfully.',
            });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (error: any) {
            let errorMessage = error.message;
            if (error.code === 'auth/wrong-password') {
                errorMessage = 'The current password you entered is incorrect.';
            }
            toast({
                variant: 'destructive',
                title: 'Password Change Failed',
                description: errorMessage,
            });
        } finally {
            setIsChangingPassword(false);
        }
    }
  };

  const handleNotificationSubscription = async () => {
    if (!firestore || !profile) return;
    setIsSubscribing(true);
    try {
        await subscribeToPushNotifications(profile.uid, firestore);
        setIsNotificationEnabled(true);
        toast({
            title: 'Notifications Enabled',
            description: 'You will now receive updates on this device.',
        });
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Failed to Enable Notifications',
            description: error.message,
        });
    } finally {
        setIsSubscribing(false);
    }
  };

  const isLoading = isAuthLoading || isClientLoading;

  if (isLoading) {
    return (
        <div>
            <Skeleton className="h-8 w-36 mb-6" />
            <Card>
            <CardHeader>
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-64 mt-2" />
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                <Skeleton className="h-24 w-24 rounded-full mx-auto" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
            </Card>
        </div>
    );
  }

  if (!profile) {
    return <div>User not found.</div>;
  }
  
  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/dashboard">
                <ArrowLeft />
                Back to Dashboard
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">My Profile</CardTitle>
                <CardDescription>
                    Update your personal details.
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div className="md:col-span-1 flex flex-col items-center text-center gap-4">
                        <Avatar className="h-32 w-32">
                            <AvatarImage src={photoURL || undefined} alt={profile.displayName || ''} />
                            <AvatarFallback className="text-4xl">{firstName?.charAt(0) || profile.email.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <Button variant="outline" type="button" onClick={() => document.getElementById('photo-upload')?.click()}>
                            Upload Photo
                        </Button>
                        <input 
                            id="photo-upload"
                            type="file"
                            accept="image/png, image/jpeg, image/gif"
                            className="hidden"
                            onChange={handlePhotoUpload}
                        />
                        <p className="text-xs text-muted-foreground">Max file size: 250KB</p>
                    </div>
                    <div className="md:col-span-2 grid grid-cols-2 gap-6">
                        <div className="grid gap-2">
                            <Label htmlFor="firstName">First name</Label>
                            <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="lastName">Last name</Label>
                            <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="dateOfBirth">Date of Birth</Label>
                            <Input id="dateOfBirth" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="gender">Gender</Label>
                            <Select value={gender || ''} onValueChange={(value: UserGender) => setGender(value)}>
                                <SelectTrigger id="gender"><SelectValue placeholder="Select..." /></SelectTrigger>
                                <SelectContent>
                                    {genders.map(g => <SelectItem key={g} value={g} className="capitalize">{g}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="phoneNumber">Phone Number</Label>
                            <Input id="phoneNumber" type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="123-456-7890" />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="emiratesId">Emirates ID</Label>
                            <Input id="emiratesId" value={emiratesId} onChange={(e) => setEmiratesId(e.target.value)} placeholder="784-1990-1234567-1" />
                        </div>
                         <div className="grid gap-2 col-span-2">
                            <Label htmlFor="email">Email</Label>
                            <Input id="email" type="email" value={profile.email} disabled />
                        </div>
                        {profile.role === 'client' && client && (
                            <div className="grid gap-2 col-span-2">
                                <Label htmlFor="clientName">Represented Client</Label>
                                <Input id="clientName" value={client.name} disabled />
                            </div>
                        )}
                    </div>
                </div>
                
                <Separator className="my-8" />

                <div className="space-y-6">
                    <h3 className="text-lg font-medium">Security</h3>
                     <form onSubmit={handlePasswordChange}>
                        <Card>
                            <CardHeader>
                                <CardTitle>Change Password</CardTitle>
                                <CardDescription>Enter your current and new password to update it.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="currentPassword">Current Password</Label>
                                    <Input id="currentPassword" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="grid gap-2">
                                        <Label htmlFor="newPassword">New Password</Label>
                                        <Input id="newPassword" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="confirmPassword">Confirm New Password</Label>
                                        <Input id="confirmPassword" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={isChangingPassword}>
                                    {isChangingPassword ? 'Changing Password...' : 'Change Password'}
                                </Button>
                            </CardFooter>
                        </Card>
                    </form>
                </div>

                <Separator className="my-8" />

                <div className="space-y-6">
                    <h3 className="text-lg font-medium">Notifications</h3>
                    <div className="rounded-lg border bg-muted/50 p-4 flex items-center justify-between">
                        <div>
                            <p className="font-medium">Push Notifications</p>
                            <p className="text-sm text-muted-foreground">Enable push notifications to receive updates on this device.</p>
                        </div>
                        <div className="flex items-center gap-2">
                            {isNotificationEnabled && <span className="text-sm text-muted-foreground">Enabled</span>}
                            <Button variant="outline" type="button" onClick={handleNotificationSubscription} disabled={isSubscribing || isNotificationEnabled}>
                                <Bell className="mr-2 h-4 w-4" />
                                {isSubscribing ? 'Subscribing...' : 'Enable Notifications'}
                            </Button>
                        </div>
                    </div>
                </div>

            </CardContent>
            <CardFooter>
                 <Button onClick={handleSaveChanges} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
            </CardFooter>
        </Card>
    </div>
  );
}
