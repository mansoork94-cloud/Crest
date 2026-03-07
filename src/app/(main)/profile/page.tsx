
'use client';

import { useEffect, useState, ChangeEvent, useMemo, useRef, FormEvent } from 'react';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Bell, Clock, Camera, FileImage, Trash2, Send, CheckCircle2, AlertCircle, Copy, Key, ShieldCheck, Info, ExternalLink, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getAuth, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { Separator } from '@/components/ui/separator';
import { UserGender, type Client } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isSubscribed, subscribeToPushNotifications } from '@/lib/notification-utils';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { sendNotification } from '@/app/notifications/actions';
import { firebaseConfig } from '@/firebase/config';

const genders: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];

export default function ProfilePage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [signatureURL, setSignatureURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [staffId, setStaffId] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isNotificationEnabled, setIsNotificationEnabled] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [vapidKey, setVapidKey] = useState((firebaseConfig as any).vapidKey || '');
  const [showVapidDialog, setShowVapidDialog] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Camera states
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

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
      signatureURL !== (profile.signatureURL || '') ||
      phoneNumber !== (profile.phoneNumber || '') ||
      emiratesId !== (profile.emiratesId || '') ||
      dateOfBirth !== (profile.dateOfBirth || '') ||
      gender !== (profile.gender || '')
    );
  }, [firstName, lastName, photoURL, signatureURL, phoneNumber, emiratesId, dateOfBirth, gender, profile, currentPassword, newPassword, confirmPassword]);

  useLeavePrompt(isDirty);

  useEffect(() => {
    isSubscribed().then(setIsNotificationEnabled);
  }, []);

  useEffect(() => {
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setPhotoURL(profile.photoURL || '');
      setSignatureURL(profile.signatureURL || '');
      setPhoneNumber(profile.phoneNumber || '');
      setStaffId(profile.staffId || '');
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

  const handleSignatureUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== 'image/png') {
        toast({
          variant: 'destructive',
          title: 'Invalid File Format',
          description: 'Please upload a transparent PNG for your signature.',
        });
        return;
      }
      if (file.size > 150 * 1024) { // 150KB limit for signature
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: 'Please upload a signature image smaller than 150KB.',
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setSignatureURL(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'user', 
          width: { ideal: 1024 }, 
          height: { ideal: 1024 } 
        } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      toast({
        variant: 'destructive',
        title: 'Camera Access Denied',
        description: 'Please enable camera permissions in your browser settings.',
      });
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (context) {
        const size = Math.min(video.videoWidth, video.videoHeight);
        const startX = (video.videoWidth - size) / 2;
        const startY = (video.videoHeight - size) / 2;
        
        canvas.width = 512;
        canvas.height = 512;
        context.drawImage(video, startX, startY, size, size, 0, 0, 512, 512);
        
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setPhotoURL(dataUrl);
        setShowCamera(false);
        stopCamera();
      }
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
        signatureURL,
        phoneNumber,
        emiratesId,
        dateOfBirth,
        gender: gender || null,
        updatedAt: new Date().toISOString(),
      };
      await updateDoc(userDocRef, dataToUpdate);

      setProfile({ ...profile, ...dataToUpdate });

      toast({
        title: 'Profile Updated',
        description: 'Your details have been successfully saved.',
      });
      router.push('/dashboard');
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
    if (!profile || !profile.email) return;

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
        await subscribeToPushNotifications(profile.uid, firestore, vapidKey);
        setIsNotificationEnabled(true);
        toast({
            title: 'FCM Registered',
            description: 'Cloud Messaging is now active for this device.',
        });
        setShowVapidDialog(false);
    } catch (error: any) {
        console.error("Linking error:", error);
        toast({
            variant: 'destructive',
            title: 'Linking Failed',
            description: error.message || 'Could not register device. Please check your VAPID key.',
        });
    } finally {
        setIsSubscribing(false);
    }
  };

  const handleSendTestNotification = async () => {
    if (!profile) return;
    setIsSendingTest(true);
    
    toast({ title: "Testing Notifications", description: "Request sent. Please wait up to 10 seconds." });
    
    const result = await sendNotification(profile.uid, {
        title: "Crest Notification Test",
        body: "Success! Your device is now correctly receiving system alerts.",
        url: "/profile"
    });
    
    if (!result.success) {
        toast({ variant: "destructive", title: "Test Failed", description: result.error });
    }
    
    setIsSendingTest(false);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied to Clipboard' });
  };

  const isLoading = isAuthLoading || isClientLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!profile) return <div>User not found.</div>;

  return (
    <div className="max-w-6xl mx-auto pb-12">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft />
            Back
        </Button>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-8">
                <Card>
                    <CardHeader>
                        <div className="flex justify-between items-start">
                            <div>
                                <CardTitle className="font-headline text-2xl">My Profile</CardTitle>
                                {profile.lastLoginAt && (
                                    <div className="mt-2 flex items-center gap-2 px-3 py-1.5 bg-muted rounded-full text-xs font-medium w-fit">
                                        <Clock className="h-3.5 w-3.5 text-primary" />
                                        <span>Last Active: {format(new Date(profile.lastLoginAt), 'MMM dd, yyyy p')}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <div className="md:col-span-1 flex flex-col items-center text-center gap-4">
                                <Avatar className="h-32 w-32 border-4 border-muted">
                                    <AvatarImage src={photoURL || undefined} alt={profile.displayName || ''} className="object-cover" />
                                    <AvatarFallback className="text-4xl">{firstName?.charAt(0) || profile.email.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="flex flex-wrap gap-2 justify-center">
                                    <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('photo-upload')?.click()}>
                                        Upload
                                    </Button>
                                    <Button variant="outline" size="sm" type="button" onClick={() => { setShowCamera(true); startCamera(); }}>
                                        <Camera className="mr-2 h-4 w-4" />
                                        Take Photo
                                    </Button>
                                </div>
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
                                <div className="grid grid-cols-2 gap-4 col-span-2">
                                    <div className="grid gap-2">
                                        <Label htmlFor="phoneNumber">Phone Number</Label>
                                        <Input id="phoneNumber" type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="123-456-7890" />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="emiratesId">Emirates ID</Label>
                                        <Input id="emiratesId" value={emiratesId} onChange={(e) => setEmiratesId(e.target.value)} placeholder="784-1990-1234567-1" />
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <Separator className="my-8" />

                        <div className="space-y-6">
                            <h3 className="text-lg font-medium flex items-center gap-2">
                                <FileImage className="h-5 w-5" /> My Signature
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                <div className="space-y-4">
                                    <p className="text-sm text-muted-foreground">
                                        Upload a digital signature to be used on official reports and acknowledgements. 
                                        Please use a transparent PNG for the best result.
                                    </p>
                                    <div className="flex gap-2">
                                        <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('signature-upload')?.click()}>
                                            Upload PNG
                                        </Button>
                                        {signatureURL && (
                                            <Button variant="ghost" size="sm" type="button" className="text-destructive" onClick={() => setSignatureURL('')}>
                                                <Trash2 className="h-4 w-4 mr-2" /> Remove
                                            </Button>
                                        )}
                                    </div>
                                    <input 
                                        id="signature-upload"
                                        type="file"
                                        accept="image/png"
                                        className="hidden"
                                        onChange={handleSignatureUpload}
                                    />
                                </div>
                                <div className="border rounded-lg p-4 bg-muted/30 flex flex-col items-center justify-center min-h-[120px]">
                                    {signatureURL ? (
                                        <div className="bg-white dark:bg-white p-2 rounded border shadow-sm">
                                            <img src={signatureURL} alt="Signature Preview" className="max-h-24 object-contain" />
                                        </div>
                                    ) : (
                                        <div className="text-center text-muted-foreground">
                                            <FileImage className="h-8 w-8 mx-auto mb-2 opacity-20" />
                                            <p className="text-xs uppercase tracking-widest font-bold">No Signature</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <Separator className="my-8" />

                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Account Details</h3>
                            <div className="grid gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="email">Email</Label>
                                    <Input id="email" type="email" value={profile.email} disabled />
                                </div>
                                {profile.role === 'client' && client && (
                                    <div className="grid gap-2">
                                        <Label htmlFor="clientName">Represented Client</Label>
                                        <Input id="clientName" value={client.name} disabled />
                                    </div>
                                )}
                            </div>
                        </div>
                    </CardContent>
                    <CardFooter className="flex justify-end border-t pt-6">
                        <Button onClick={handleSaveChanges} disabled={isSaving}>
                            {isSaving ? 'Saving...' : 'Save All Changes'}
                        </Button>
                    </CardFooter>
                </Card>
            </div>

            <div className="space-y-8">
                {/* Dedicated Cloud Messaging Section */}
                <Card className="border-primary/20 bg-primary/5">
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Bell className="h-5 w-5 text-primary" />
                            Cloud Messaging (FCM)
                        </CardTitle>
                        <CardDescription>Register this device to receive real-time push notifications.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className={cn(
                            "flex flex-col gap-3 p-3 rounded-lg border bg-background shadow-sm",
                            (isNotificationEnabled && profile.fcmToken) ? "border-primary/20" : "border-muted"
                        )}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    {(isNotificationEnabled && profile.fcmToken) ? (
                                        <ShieldCheck className="h-4 w-4 text-primary" />
                                    ) : (
                                        <AlertCircle className="h-4 w-4 text-muted-foreground" />
                                    )}
                                    <span className="text-sm font-bold">
                                        {(isNotificationEnabled && profile.fcmToken) ? 'Linked & Active' : 'Disconnected'}
                                    </span>
                                </div>
                                <Button 
                                    variant={(isNotificationEnabled && profile.fcmToken) ? "outline" : "default"} 
                                    size="sm" 
                                    onClick={() => setShowVapidDialog(true)} 
                                    disabled={isSubscribing}
                                >
                                    {isSubscribing ? <RefreshCw className="h-3 w-3 animate-spin mr-2" /> : null}
                                    {isSubscribing ? 'Registering...' : (isNotificationEnabled && profile.fcmToken) ? 'Refresh Link' : 'Register Device'}
                                </Button>
                            </div>
                            
                            {(isNotificationEnabled && profile.fcmToken) && (
                                <Button variant="ghost" size="sm" onClick={handleSendTestNotification} disabled={isSendingTest} className="w-full text-xs h-8 border border-dashed border-primary/30">
                                    <Send className="h-3 w-3 mr-2" /> Send Test Notification
                                </Button>
                            )}
                        </div>

                        {vapidKey && (
                            <div className="space-y-2">
                                <Label className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Active VAPID Public Key</Label>
                                <div className="flex gap-2">
                                    <Input value={vapidKey} readOnly className="h-8 text-[10px] font-mono bg-muted/30" />
                                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => copyToClipboard(vapidKey)}>
                                        <Copy className="h-3 w-3" />
                                    </Button>
                                </div>
                            </div>
                        )}

                        {profile.fcmToken && (
                            <div className="space-y-2">
                                <Label className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Device Token (FCM)</Label>
                                <div className="flex gap-2">
                                    <Input value={profile.fcmToken} readOnly className="h-8 text-[10px] font-mono bg-muted/30" />
                                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => copyToClipboard(profile.fcmToken!)}>
                                        <Copy className="h-3 w-3" />
                                    </Button>
                                </div>
                                <div className="p-3 bg-muted rounded-md space-y-2">
                                    <p className="text-[10px] font-bold flex items-center gap-1.5">
                                        <Info className="h-3 w-3" /> HOW TO TEST:
                                    </p>
                                    <p className="text-[10px] text-muted-foreground leading-snug">
                                        1. Copy the token above.<br/>
                                        2. Go to <strong>Firebase Console</strong> &gt; <strong>Messaging</strong>.<br/>
                                        3. Create a campaign, click <strong>"Send test message"</strong>.<br/>
                                        4. Paste the token and click <strong>Test</strong>.
                                    </p>
                                    <Button variant="link" size="sm" className="h-auto p-0 text-[10px] font-bold h-4" asChild>
                                        <a href="https://console.firebase.google.com/" target="_blank" rel="noopener noreferrer">
                                            Open Firebase Console <ExternalLink className="ml-1 h-2 w-2" />
                                        </a>
                                    </Button>
                                </div>
                            </div>
                        )}

                        <div className="p-3 bg-blue-50 border border-blue-100 rounded-md">
                            <p className="text-[11px] text-blue-800 leading-snug">
                                <Info className="inline h-3 w-3 mr-1 mb-0.5" />
                                <strong>Setup:</strong> You need your **Web Push Certificate Key** from Firebase Console &gt; Project Settings &gt; Cloud Messaging.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Account Security</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <form onSubmit={handlePasswordChange} className="space-y-4">
                            <Label className="text-sm font-semibold">Change Password</Label>
                            <div className="grid gap-2">
                                <Label htmlFor="currentPassword">Current Password</Label>
                                <Input id="currentPassword" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="newPassword">New Password</Label>
                                <Input id="newPassword" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                                <Input id="confirmPassword" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                            </div>
                            <Button type="submit" className="w-full" disabled={isChangingPassword}>
                                {isChangingPassword ? 'Updating...' : 'Update Password'}
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                {profile.loginHistory && profile.loginHistory.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Recent Sessions</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                                {profile.loginHistory.slice(-10).reverse().map((timestamp, i) => (
                                    <div key={i} className="flex items-center justify-between text-xs p-2 border rounded-md">
                                        <div className="flex items-center gap-2">
                                            <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                                            <span className="font-medium">
                                                {format(new Date(timestamp), 'MMM dd, yyyy')}
                                            </span>
                                        </div>
                                        <span className="text-muted-foreground">
                                            {format(new Date(timestamp), 'p')}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>

        <Dialog open={showCamera} onOpenChange={(open) => { if(!open) stopCamera(); setShowCamera(open); }}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Take Profile Photo</DialogTitle>
                    <DialogDescription>Position yourself in the center of the frame.</DialogDescription>
                </DialogHeader>
                <div className="relative aspect-square overflow-hidden rounded-lg bg-muted border">
                    <video 
                        ref={videoRef} 
                        className="h-full w-full object-cover -scale-x-100" 
                        autoPlay 
                        muted 
                        playsInline
                    />
                    <canvas ref={canvasRef} className="hidden" width={512} height={512} />
                </div>
                <DialogFooter className="flex-row justify-center gap-2">
                    <Button variant="outline" onClick={() => { stopCamera(); setShowCamera(false); }}>Cancel</Button>
                    <Button onClick={capturePhoto}>Capture</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <Dialog open={showVapidDialog} onOpenChange={setShowVapidDialog}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Key className="h-5 w-5" /> Cloud Messaging Setup</DialogTitle>
                    <DialogDescription>
                        Confirm your **VAPID Public Key** to link this device.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="grid gap-2">
                        <Label htmlFor="vapidKey">VAPID Public Key</Label>
                        <Input 
                            id="vapidKey" 
                            placeholder="VAPID Key from config..." 
                            value={vapidKey} 
                            onChange={(e) => setVapidKey(e.target.value)}
                        />
                    </div>
                    <div className="p-3 bg-muted rounded-md text-[11px] space-y-2">
                        <p className="font-bold">Where to find this:</p>
                        <ol className="list-decimal list-inside space-y-1 ml-1">
                            <li>Go to **Firebase Console** &gt; Project Settings</li>
                            <li>Open the **Cloud Messaging** tab</li>
                            <li>Scroll to **Web configuration** at the bottom</li>
                            <li>Generate or Copy the **Key pair** from the certificate section</li>
                        </ol>
                    </div>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                    <Button onClick={handleNotificationSubscription} disabled={!vapidKey.trim() || isSubscribing}>
                        {isSubscribing ? <RefreshCw className="h-3 w-3 animate-spin mr-2" /> : null}
                        {isSubscribing ? 'Linking...' : (isNotificationEnabled && profile.fcmToken) ? 'Refresh Link' : 'Register Device'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  );
}
