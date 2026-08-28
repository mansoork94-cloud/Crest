'use client';

import { useEffect, useState, ChangeEvent, useMemo, useRef, FormEvent } from 'react';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, updateDoc, collection } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Clock, Camera, FileImage, Trash2, Building, Trophy, Zap, MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getAuth, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { Separator } from '@/components/ui/separator';
import { UserGender, type Client, type Project, type AMC, type Troubleshooting, type GeneralTask, type Inspection, PointWeights, type PPMReport, type SiteVisit } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { format, startOfMonth, endOfDay, isWithinInterval, startOfDay } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const genders: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];

export default function ProfilePage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [signatureURL, setSignatureURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [isSaving, setIsSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const isAdmin = profile?.role === 'admin';

  // Camera states
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: allClients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  // COLLECTIONS FOR POINT CALCULATION
  const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
  const { data: projects } = useCollection<Project>(projectsCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs } = useCollection<AMC>(amcsCollection);

  const reportsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'ppm-reports') : null), [firestore]);
  const { data: ppmReports } = useCollection<PPMReport>(reportsCollection);

  const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
  const { data: troubleshootings } = useCollection<Troubleshooting>(troubleshootingsCollection);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: inspections } = useCollection<Inspection>(inspectionsCollection);
  
  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: siteVisits } = useCollection<SiteVisit>(siteVisitsCollection);

  const weightsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'pointWeights', 'main') : null), [firestore]);
  const { data: weights } = useDoc<PointWeights>(weightsRef);

  const isPointsEnabled = weights?.isEnabled ?? true;

  const representedClients = useMemo(() => {
    if (!profile || !allClients) return [];
    const ids = new Set(profile.clientIds || (profile.clientId ? [profile.clientId] : []));
    return allClients.filter(c => ids.has(c.id));
  }, [profile, allClients]);

  // POINT CALCULATION LOGIC
  const performanceData = useMemo(() => {
    if (!mounted || !profile || !projects || !troubleshootings || !amcs || !generalTasks || !inspections || !ppmReports || !siteVisits || !isPointsEnabled) return { monthly: 0, overall: 0 };

    const now = new Date();
    const monthRange = { start: startOfMonth(now), end: endOfDay(now) };
    const overallRange = weights?.calculationStartDate 
        ? { start: startOfDay(new Date(weights.calculationStartDate)), end: endOfDay(now) }
        : null;

    const w = {
      projectWork: weights?.projectWork ?? 10,
      troubleshooting: weights?.troubleshooting ?? 15,
      ppmVisit: weights?.ppmVisit ?? 12,
      inspection: weights?.inspection ?? 20,
      generalTask: weights?.generalTask ?? 5,
      siteVisit: weights?.siteVisit ?? 10,
      appUpdate: weights?.appUpdate ?? 2,
      projectLead: weights?.projectLead ?? 5,
    };

    let overallPoints = 0;
    let monthlyPoints = 0;
    const targetUserId = profile.uid;

    projects.forEach(p => {
        const overallUniqueDates = new Set<string>();
        const monthlyUniqueDates = new Set<string>();
        const isLead = p.members?.find(m => m.uid === targetUserId)?.role === 'lead';
        const dailyRate = (w.projectWork || 0) + (isLead ? (w.projectLead || 0) : 0);

        (p.groupWorkLogs || []).forEach(log => {
            const logDate = new Date(log.date);
            if (log.users.some(u => u.uid === targetUserId)) {
                if (isWithinInterval(logDate, monthRange)) {
                    monthlyUniqueDates.add(log.date);
                }
                if (!overallRange || isWithinInterval(logDate, overallRange)) {
                    overallUniqueDates.add(log.date);
                }
            }
            if (log.createdByUid === targetUserId) {
                if (isWithinInterval(logDate, monthRange)) {
                    monthlyPoints += (w.appUpdate || 0);
                }
                if (!overallRange || isWithinInterval(logDate, overallRange)) {
                    overallPoints += (w.appUpdate || 0);
                }
            }
        });
        overallPoints += overallUniqueDates.size * dailyRate;
        monthlyPoints += monthlyUniqueDates.size * dailyRate;
    });

    troubleshootings.forEach(ts => {
        if (ts.status === 'Resolved') {
            const tsDate = ts.date ? new Date(ts.date) : null;
            const updateDate = ts.updatedAt ? new Date(ts.updatedAt) : null;

            if (tsDate && (ts.memberUids?.includes(targetUserId) || ts.assistanceUids?.includes(targetUserId))) {
                if (isWithinInterval(tsDate, monthRange)) {
                    monthlyPoints += (w.troubleshooting || 0);
                }
                if (!overallRange || isWithinInterval(tsDate, overallRange)) {
                    overallPoints += (w.troubleshooting || 0);
                }
            }
            if (updateDate && ts.updatedByUid === targetUserId) {
                if (isWithinInterval(updateDate, monthRange)) {
                    monthlyPoints += (w.appUpdate || 0);
                }
                if (!overallRange || isWithinInterval(updateDate, overallRange)) {
                    overallPoints += (w.appUpdate || 0);
                }
            }
        }
    });

    amcs.forEach(amc => {
        (amc.ppmVisits || []).forEach(v => {
            const visitDate = v.scheduledDate ? new Date(v.scheduledDate) : null;
            if (v.status === 'Completed' && v.members?.some(m => m.uid === targetUserId) && visitDate) {
                if (isWithinInterval(visitDate, monthRange)) {
                    monthlyPoints += (w.ppmVisit || 0);
                }
                if (!overallRange || isWithinInterval(visitDate, overallRange)) {
                    overallPoints += (w.ppmVisit || 0);
                }
            }
        });
    });

    ppmReports.forEach(r => {
        const rDate = r.createdAt ? new Date(r.createdAt) : null;
        if (rDate && r.createdByUid === targetUserId) {
            if (isWithinInterval(rDate, monthRange)) {
                monthlyPoints += (w.appUpdate || 0);
            }
            if (!overallRange || isWithinInterval(rDate, overallRange)) {
                overallPoints += (w.appUpdate || 0);
            }
        }
    });

    generalTasks.forEach(gt => {
        if (isWithinInterval(new Date(gt.dueDate), monthRange)) {
            if (gt.status === 'Done' && (gt.memberUids?.includes(targetUserId) || gt.assistanceUids?.includes(targetUserId))) {
                const gtDate = new Date(gt.dueDate);
                if (isWithinInterval(gtDate, monthRange)) {
                    monthlyPoints += (w.generalTask || 0);
                }
                if (!overallRange || isWithinInterval(gtDate, overallRange)) {
                    overallPoints += (w.generalTask || 0);
                }
            }
            if (gt.updatedByUid === targetUserId) {
                const updateDate = gt.updatedAt ? new Date(gt.updatedAt) : new Date(gt.dueDate);
                if (isWithinInterval(updateDate, monthRange)) {
                    monthlyPoints += (w.appUpdate || 0);
                }
                if (!overallRange || isWithinInterval(updateDate, overallRange)) {
                    overallPoints += (w.appUpdate || 0);
                }
            }
        }
    });

    inspections.forEach(i => {
        const iDate = i.date ? new Date(i.date) : null;
        const updateDate = i.updatedAt ? new Date(i.updatedAt) : null;
        
        if (i.status === 'Completed' && i.inspectorUids?.includes(targetUserId) && iDate) {
            if (isWithinInterval(iDate, monthRange)) {
                monthlyPoints += (w.inspection || 0);
            }
            if (!overallRange || isWithinInterval(iDate, overallRange)) {
                overallPoints += (w.inspection || 0);
            }
        }
        if (updateDate && i.updatedByUid === targetUserId) {
            if (isWithinInterval(updateDate, monthRange)) {
                monthlyPoints += (w.appUpdate || 0);
            }
            if (!overallRange || isWithinInterval(updateDate, overallRange)) {
                overallPoints += (w.appUpdate || 0);
            }
        }
    });
    
    siteVisits.forEach(v => {
        const vDate = v.date ? new Date(v.date) : null;
        if (v.status === 'completed' && v.memberUids?.includes(targetUserId) && vDate) {
            if (isWithinInterval(vDate, monthRange)) {
                monthlyPoints += (w.siteVisit || 0);
            }
            if (!overallRange || isWithinInterval(vDate, overallRange)) {
                overallPoints += (w.siteVisit || 0);
            }
        }
    });

    return {
        monthly: Math.round(monthlyPoints),
        overall: Math.round(overallPoints)
    };
  }, [mounted, profile, projects, troubleshootings, amcs, generalTasks, inspections, siteVisits, ppmReports, weights, isPointsEnabled]);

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
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setPhotoURL(profile.photoURL || '');
      setSignatureURL(profile.signatureURL || '');
      setPhoneNumber(profile.phoneNumber || '');
      setEmiratesId(profile.emiratesId || '');
      setDateOfBirth(profile.dateOfBirth || '');
      setGender(profile.gender || '');
    }
  }, [profile]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 250 * 1024) { 
        toast({ variant: 'destructive', title: 'Image too large', description: 'Please upload an image smaller than 250KB.' });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => { if (typeof reader.result === 'string') setPhotoURL(reader.result); };
      reader.readAsDataURL(file);
    }
  };

  const handleSignatureUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== 'image/png') {
        toast({ variant: 'destructive', title: 'Invalid File Format', description: 'Please upload a transparent PNG for your signature.' });
        return;
      }
      if (file.size > 150 * 1024) {
        toast({ variant: 'destructive', title: 'Image too large', description: 'Please upload a signature image smaller than 150KB.' });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setSignatureURL(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1024 }, height: { ideal: 1024 } } });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      toast({ variant: 'destructive', title: 'Camera Access Denied', description: 'Please enable camera permissions.' });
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
      const dataToUpdate = { firstName, lastName, displayName, photoURL, signatureURL, phoneNumber, emiratesId, dateOfBirth, gender: gender || null, updatedAt: new Date().toISOString() };
      await updateDoc(userDocRef, dataToUpdate);
      setProfile({ ...profile, ...dataToUpdate });
      toast({ title: 'Profile Updated' });
      router.push('/dashboard');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ variant: 'destructive', title: 'Passwords do not match' });
      return;
    }
    if (newPassword.length < 6) {
        toast({ variant: 'destructive', title: 'Password too weak' });
        return;
    }
    if (!profile || !profile.email) return;
    setIsChangingPassword(true);
    const auth = getAuth();
    const user = auth.currentUser;
    if (user) {
        try {
            if (isAdmin) {
                // Admins require old password for re-authentication
                const credential = EmailAuthProvider.credential(user.email!, currentPassword);
                await reauthenticateWithCredential(user, credential);
            }
            
            await updatePassword(user, newPassword);
            toast({ title: 'Password Changed' });
            setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
        } catch (error: any) {
            if (error.code === 'auth/requires-recent-login') {
                toast({ 
                    variant: 'destructive', 
                    title: 'Security Sync Required', 
                    description: 'For security, please sign out and sign back in to complete this password change.' 
                });
            } else {
                toast({ variant: 'destructive', title: 'Password Change Failed', description: error.message });
            }
        } finally {
            setIsChangingPassword(false);
        }
    }
  };

  if (!mounted || isAuthLoading || isClientsLoading) {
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
                                <div className="flex items-center gap-4">
                                  <CardTitle className="font-headline text-2xl">My Profile</CardTitle>
                                  {profile.role !== 'client' && isPointsEnabled && (
                                    <div className="flex items-center gap-2">
                                        <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 h-7 px-3 font-black text-xs uppercase gap-1.5 shadow-sm">
                                            <Trophy className="h-3.5 w-3.5" /> {performanceData.monthly} Points this Month
                                        </Badge>
                                        <Badge variant="outline" className="h-7 px-3 font-black text-xs uppercase gap-1.5 border-dashed">
                                            <TrendingUp className="h-3.5 w-3.5" /> {performanceData.overall} Overall
                                        </Badge>
                                    </div>
                                  )}
                                </div>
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
                                    <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('photo-upload')?.click()}>Upload</Button>
                                    <Button variant="outline" size="sm" type="button" onClick={() => { setShowCamera(true); startCamera(); }}>
                                        <Camera className="mr-2 h-4 w-4" /> Take Photo
                                    </Button>
                                </div>
                                <input id="photo-upload" type="file" accept="image/png, image/jpeg, image/gif" className="hidden" onChange={handlePhotoUpload} />
                                <p className="text-xs text-muted-foreground">Max file size: 250KB</p>
                            </div>
                            <div className="md:col-span-2 grid grid-cols-2 gap-6">
                                <div className="grid gap-2"><Label htmlFor="firstName">First name</Label><Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div>
                                <div className="grid gap-2"><Label htmlFor="lastName">Last name</Label><Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} /></div>
                                <div className="grid gap-2"><Label htmlFor="dateOfBirth">Date of Birth</Label><Input id="dateOfBirth" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} /></div>
                                <div className="grid gap-2"><Label htmlFor="gender">Gender</Label><Select value={gender || ''} onValueChange={(value: UserGender) => setGender(value)}><SelectTrigger id="gender"><SelectValue placeholder="Select..." /></SelectTrigger><SelectContent>{genders.map(g => <SelectItem key={g} value={g} className="capitalize">{g}</SelectItem>)}</SelectContent></Select></div>
                                <div className="grid grid-cols-2 gap-4 col-span-2">
                                    <div className="grid gap-2"><Label htmlFor="phoneNumber">Phone Number</Label><Input id="phoneNumber" type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="123-456-7890" /></div>
                                    <div className="grid gap-2"><Label htmlFor="emiratesId">Emirates ID</Label><Input id="emiratesId" value={emiratesId} onChange={(e) => setEmiratesId(e.target.value)} placeholder="784-1990-1234567-1" /></div>
                                </div>
                            </div>
                        </div>
                        <Separator className="my-8" /><div className="space-y-6"><h3 className="text-lg font-medium flex items-center gap-2"><FileImage className="h-5 w-5" /> My Signature</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start"><div className="space-y-4"><p className="text-sm text-muted-foreground">Upload a digital signature to be used on official reports and acknowledgements. Please use a transparent PNG for the best result.</p><div className="flex gap-2"><Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('signature-upload')?.click()}>Upload PNG</Button>{signatureURL && (<Button variant="ghost" size="sm" type="button" className="text-destructive" onClick={() => setSignatureURL('')}><Trash2 className="h-4 w-4 mr-2" /> Remove</Button>)}</div><input id="signature-upload" type="file" accept="image/png" className="hidden" onChange={handleSignatureUpload} /></div><div className="border rounded-lg p-4 bg-muted/30 flex flex-col items-center justify-center min-h-[120px]">{signatureURL ? (<div className="bg-white dark:bg-white p-2 rounded border shadow-sm text-center"><img src={signatureURL} alt="Signature Preview" className="max-h-24 object-contain mx-auto" /></div>) : (<div className="text-center text-muted-foreground"><FileImage className="h-8 w-8 mx-auto mb-2 opacity-20" /><p className="text-xs uppercase tracking-widest font-bold">No Signature</p></div>)}</div></div></div><Separator className="my-8" /><div className="space-y-4"><h3 className="text-lg font-medium">Account Details</h3><div className="grid gap-4"><div className="grid gap-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" value={profile.email} disabled /></div>{profile.role === 'client' && (<div className="grid gap-2"><Label className="flex items-center gap-2"><Building className="h-4 w-4 text-muted-foreground" />Represented Client Organizations</Label><div className="flex flex-wrap gap-2 mt-1">{representedClients.length > 0 ? representedClients.map(c => (<Badge key={c.id} variant="secondary" className="px-3 py-1 text-sm font-medium">{c.name}</Badge>)) : (<p className="text-sm text-muted-foreground italic">No organizations assigned.</p>)}</div></div>)}</div></div></CardContent>
                    <CardFooter className="flex justify-end border-t pt-6"><Button onClick={handleSaveChanges} disabled={isSaving}>{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Save All Changes'}</Button></CardFooter>
                </Card>
            </div>
            <div className="space-y-8">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Account Security</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <form onSubmit={handlePasswordChange} className="space-y-4">
                            <Label className="text-sm font-semibold">Change Password</Label>
                            {isAdmin && (
                                <div className="grid gap-2">
                                    <Label htmlFor="currentPassword">Current Password</Label>
                                    <Input 
                                        id="currentPassword" 
                                        type="password" 
                                        value={currentPassword} 
                                        onChange={(e) => setCurrentPassword(e.target.value)} 
                                        required 
                                    />
                                </div>
                            )}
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
                                            <span className="font-medium">{format(new Date(timestamp), 'MMM dd, yyyy')}</span>
                                        </div>
                                        <span className="text-muted-foreground">{format(new Date(timestamp), 'p')}</span>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
        <Dialog open={showCamera} onOpenChange={(open) => { if(!open) stopCamera(); setShowCamera(open); }}><DialogContent className="sm:max-w-md"><DialogHeader> <DialogTitle>Take Profile Photo</DialogTitle><DialogDescription>Position yourself in the center of the frame.</DialogDescription></DialogHeader><div className="relative aspect-square overflow-hidden rounded-lg bg-muted border"><video ref={videoRef} className="h-full w-full object-cover -scale-x-100" autoPlay muted playsInline /><canvas ref={canvasRef} className="hidden" width={512} height={512} /></div><DialogFooter className="flex-row justify-center gap-2"><Button variant="outline" onClick={() => { stopCamera(); setShowCamera(false); }}>Cancel</Button><Button onClick={capturePhoto}>Capture</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
