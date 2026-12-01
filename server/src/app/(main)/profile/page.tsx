'use client';

import { useEffect, useState, ChangeEvent, useRef, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import type { UserGender } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  Briefcase,
  Camera,
  FileImage,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  User,
  Zap,
} from 'lucide-react';

const GENDERS: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];

export default function ProfilePage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [signatureURL, setSignatureURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<string>('');
  const [staffId, setStaffId] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [joinDate, setJoinDate] = useState('');
  const [dutyStatus, setDutyStatus] = useState('on-duty');
  const [isSaving, setIsSaving] = useState(false);

  // Points summary from /api/points
  const [points, setPoints] = useState<{ totalPoints: number; monthlyPoints: number; isEnabled: boolean }>({
    totalPoints: 0,
    monthlyPoints: 0,
    isEnabled: true,
  });

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Webcam state
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [profRes, ptsRes] = await Promise.all([
          fetch('/api/profile', { cache: 'no-store' }),
          fetch('/api/points', { cache: 'no-store' }),
        ]);
        if (profRes.ok && active) {
          const data = await profRes.json();
          const p = data?.profile;
          if (p) {
            setFirstName(p.firstName || '');
            setLastName(p.lastName || '');
            setPhotoURL(p.photoURL || '');
            setSignatureURL(p.signatureURL || '');
            setPhoneNumber(p.phoneNumber || '');
            setEmiratesId(p.emiratesId || '');
            setDateOfBirth(p.dateOfBirth || '');
            setGender(p.gender || '');
            setStaffId(p.staffId || '');
            setJobTitle(p.jobTitle || '');
            setJoinDate(p.joinDate || '');
            setDutyStatus(p.dutyStatus || 'on-duty');
          }
        }
        if (ptsRes.ok && active) {
          const pts = await ptsRes.json();
          setPoints({
            totalPoints: Number(pts?.totalPoints) || 0,
            monthlyPoints: Number(pts?.monthlyPoints) || 0,
            isEnabled: pts?.isEnabled !== false,
          });
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingProfile(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 350 * 1024) {
      toast({
        variant: 'destructive',
        title: 'Image Too Large',
        description: 'Please choose a photo smaller than 350KB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setPhotoURL(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSignatureUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/png') {
      toast({
        variant: 'destructive',
        title: 'PNG Required',
        description: 'Please upload a transparent PNG image for your signature.',
      });
      return;
    }
    if (file.size > 200 * 1024) {
      toast({
        variant: 'destructive',
        title: 'Signature Too Large',
        description: 'Please upload a signature smaller than 200KB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setSignatureURL(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      toast({
        variant: 'destructive',
        title: 'Camera Denied',
        description: 'Please allow camera access in your browser.',
      });
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    canvas.width = 400;
    canvas.height = 400;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 400, 400);
    setPhotoURL(canvas.toDataURL('image/jpeg', 0.8));
    stopCamera();
    setShowCamera(false);
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          phoneNumber,
          emiratesId,
          dateOfBirth,
          gender,
          photoURL: photoURL || null,
          signatureURL: signatureURL || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save profile');

      if (profile && json.profile) {
        setProfile({
          ...profile,
          ...json.profile,
        });
      }
      toast({
        title: 'Profile Updated',
        description: 'Your personal information, photo, and signature have been saved.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not update profile.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast({
        variant: 'destructive',
        title: 'Password Too Short',
        description: 'New password must be at least 6 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Passwords Do Not Match',
        description: 'Please make sure New Password and Confirm Password match.',
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Password change failed');

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({
        title: 'Password Changed',
        description: 'Your password has been updated for web and mobile login.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Password Update Failed',
        description: err?.message || 'Could not update password.',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (isAuthLoading || loadingProfile || !profile) {
    return (
      <div className="max-w-4xl mx-auto p-4 space-y-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const displayName =
    `${firstName} ${lastName}`.trim() || profile.displayName || profile.email || 'User';
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <div className="max-w-4xl mx-auto space-y-5 p-3 sm:p-5 pb-12">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.back()}
        className="text-gray-600 hover:text-[#2e5b3e] hover:bg-emerald-50 h-8 px-2 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back
      </Button>

      {/* Profile Hero Card */}
      <Card className="rounded-2xl border border-emerald-100 bg-gradient-to-r from-[#2e5b3e] to-[#3c7651] text-white shadow-md overflow-hidden">
        <CardContent className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar className="h-18 w-18 sm:h-20 sm:w-20 border-2 border-white/80 shadow-md bg-white/15">
              {photoURL ? <AvatarImage src={photoURL} alt={displayName} className="object-cover" /> : null}
              <AvatarFallback className="bg-emerald-900/50 text-white text-2xl font-black">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">{displayName}</h1>
                <Badge className="bg-white/20 hover:bg-white/20 text-white border-none text-[10px] uppercase font-bold">
                  {profile.role}
                </Badge>
                <Badge className="bg-emerald-300/25 hover:bg-emerald-300/25 text-emerald-50 border-none text-[10px] uppercase font-bold">
                  {dutyStatus}
                </Badge>
              </div>
              <p className="text-xs text-emerald-100 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                {profile.email}
              </p>
              {(jobTitle || staffId) && (
                <p className="text-xs text-emerald-100/90 flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5" />
                  {[jobTitle, staffId ? `ID: ${staffId}` : ''].filter(Boolean).join(' • ')}
                </p>
              )}
            </div>
          </div>

          {points.isEnabled && (
            <div className="flex items-center gap-3 bg-white/12 backdrop-blur-xs rounded-xl px-4 py-3 border border-white/15 shrink-0">
              <div className="text-center pr-3 border-r border-white/20">
                <p className="text-[10px] uppercase font-bold text-emerald-100 flex items-center gap-1 justify-center">
                  <Zap className="h-3 w-3" /> Month
                </p>
                <p className="text-xl font-black">{points.monthlyPoints}</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] uppercase font-bold text-emerald-100 flex items-center gap-1 justify-center">
                  <Trophy className="h-3 w-3" /> Overall
                </p>
                <p className="text-xl font-black">{points.totalPoints}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Structured 3-Tab Profile Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
        <Tabs defaultValue="personal" className="w-full">
          <div className="px-5 pt-4 border-b border-gray-100 bg-[#fafcfb]">
            <TabsList className="bg-emerald-50/70 p-1 rounded-xl h-auto flex flex-wrap gap-1 w-full sm:w-auto">
              <TabsTrigger
                value="personal"
                className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5 px-3.5 py-2"
              >
                <User className="h-3.5 w-3.5" />
                Personal Info
              </TabsTrigger>
              <TabsTrigger
                value="media"
                className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5 px-3.5 py-2"
              >
                <Camera className="h-3.5 w-3.5" />
                Photo &amp; Signature
              </TabsTrigger>
              <TabsTrigger
                value="security"
                className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5 px-3.5 py-2"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Account Security
              </TabsTrigger>
            </TabsList>
          </div>

          {/* TAB 1: PERSONAL INFO */}
          <TabsContent value="personal" className="p-5 sm:p-6 space-y-5 m-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">First Name</Label>
                <Input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Last Name</Label>
                <Input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold flex items-center gap-1">
                  <Phone className="h-3 w-3 text-[#52ab76]" /> Phone Number
                </Label>
                <Input
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+971 50 000 0000"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Emirates ID</Label>
                <Input
                  value={emiratesId}
                  onChange={(e) => setEmiratesId(e.target.value)}
                  placeholder="784-XXXX-XXXXXXX-X"
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date of Birth</Label>
                <Input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Gender</Label>
                <Select value={gender} onValueChange={setGender}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g} value={g} className="text-xs">
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Read-only Employment Info */}
            <div className="rounded-xl bg-[#fafcfb] border border-gray-100 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase text-gray-500">Staff ID</p>
                <p className="text-xs font-bold text-gray-800 mt-0.5">{staffId || 'Not assigned'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-gray-500">Job Title</p>
                <p className="text-xs font-bold text-gray-800 mt-0.5">{jobTitle || 'Not set'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-gray-500">Join Date</p>
                <p className="text-xs font-bold text-gray-800 mt-0.5">{joinDate || 'Not set'}</p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button
                size="sm"
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5 px-5"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Personal Info
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: PHOTO & SIGNATURE */}
          <TabsContent value="media" className="p-5 sm:p-6 space-y-6 m-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Profile Photo */}
              <div className="rounded-xl border border-gray-100 p-4 space-y-3 bg-[#fafcfb]">
                <Label className="text-xs font-bold uppercase text-[#2e5b3e]">Profile Photo</Label>
                <div className="flex items-center gap-4">
                  <Avatar className="h-20 w-20 border border-emerald-200">
                    {photoURL ? <AvatarImage src={photoURL} alt={displayName} className="object-cover" /> : null}
                    <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-xl font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold cursor-pointer hover:bg-emerald-50">
                      <Upload className="h-3.5 w-3.5 text-[#2e5b3e]" />
                      Upload Photo
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1.5"
                      onClick={() => {
                        setShowCamera(true);
                        setTimeout(startCamera, 150);
                      }}
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Take with Camera
                    </Button>
                    {photoURL && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-red-600 hover:bg-red-50 justify-start px-2"
                        onClick={() => setPhotoURL('')}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove Photo
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Signature */}
              <div className="rounded-xl border border-gray-100 p-4 space-y-3 bg-[#fafcfb]">
                <Label className="text-xs font-bold uppercase text-[#2e5b3e]">
                  Official Signature (Transparent PNG)
                </Label>
                <div className="h-24 rounded-lg border border-dashed border-gray-300 bg-white flex items-center justify-center overflow-hidden p-2">
                  {signatureURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={signatureURL} alt="Signature" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-gray-400 flex items-center gap-1.5">
                      <FileImage className="h-4 w-4" /> No signature uploaded
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold cursor-pointer hover:bg-emerald-50">
                    <Upload className="h-3.5 w-3.5 text-[#2e5b3e]" />
                    Upload PNG Signature
                    <input type="file" accept="image/png" onChange={handleSignatureUpload} className="hidden" />
                  </label>
                  {signatureURL && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-red-600 hover:bg-red-50"
                      onClick={() => setSignatureURL('')}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button
                size="sm"
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5 px-5"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Photo &amp; Signature
              </Button>
            </div>
          </TabsContent>

          {/* TAB 3: ACCOUNT SECURITY */}
          <TabsContent value="security" className="p-5 sm:p-6 m-0">
            <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
              <div className="flex items-center gap-2 text-[#2e5b3e]">
                <ShieldCheck className="h-5 w-5" />
                <div>
                  <CardTitle className="text-sm font-bold text-gray-900">Change Password</CardTitle>
                  <CardDescription className="text-xs">
                    Updates your login password for Web, Android, and iOS apps immediately.
                  </CardDescription>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Current Password</Label>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">New Password (min 6 characters)</Label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Confirm New Password</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="h-9 text-xs"
                />
              </div>

              <Button
                type="submit"
                size="sm"
                disabled={isChangingPassword}
                className="bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5 px-5"
              >
                {isChangingPassword ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                Update Password
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </Card>

      {/* Camera Dialog */}
      <Dialog
        open={showCamera}
        onOpenChange={(open) => {
          if (!open) stopCamera();
          setShowCamera(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Capture Profile Photo</DialogTitle>
            <DialogDescription className="text-xs">
              Center your face and click Capture.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl overflow-hidden bg-black aspect-square">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                stopCamera();
                setShowCamera(false);
              }}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={capturePhoto} className="bg-[#2e5b3e] hover:bg-[#234730]">
              Capture Photo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
