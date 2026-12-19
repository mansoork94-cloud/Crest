'use client';

import { useAuth } from '@/firebase/auth/auth-provider';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && user && pathname !== '/signup') {
      router.push('/dashboard');
    }
  }, [user, isLoading, pathname, router]);

  return (
    <div
      className="min-h-screen relative flex items-center justify-center bg-gradient-to-br from-[#e7f3ec] via-[#f5faf7] to-[#dcece2] p-4 sm:p-6 overflow-hidden"
      suppressHydrationWarning
    >
      <style jsx global>{`
        @keyframes crestFloatSlow {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          33% {
            transform: translate3d(42px, -28px, 0) scale(1.08);
          }
          66% {
            transform: translate3d(-24px, 32px, 0) scale(0.95);
          }
        }
        @keyframes crestFloatReverse {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          33% {
            transform: translate3d(-38px, 26px, 0) scale(1.06);
          }
          66% {
            transform: translate3d(30px, -22px, 0) scale(0.94);
          }
        }
        @keyframes crestPulseDrift {
          0%, 100% {
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0.22;
          }
          50% {
            transform: translate3d(-46%, -54%, 0) scale(1.14);
            opacity: 0.34;
          }
        }
        @keyframes crestGridShift {
          0% {
            background-position: 0px 0px;
          }
          100% {
            background-position: 48px 48px;
          }
        }
        .crest-orb-1 {
          animation: crestFloatSlow 16s ease-in-out infinite;
        }
        .crest-orb-2 {
          animation: crestFloatReverse 20s ease-in-out infinite;
        }
        .crest-orb-3 {
          animation: crestPulseDrift 14s ease-in-out infinite;
        }
        .crest-grid-drift {
          animation: crestGridShift 24s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .crest-orb-1,
          .crest-orb-2,
          .crest-orb-3,
          .crest-grid-drift {
            animation: none !important;
          }
        }
      `}</style>

      {/* Slowly drifting architectural dot grid */}
      <div
        className="crest-grid-drift absolute inset-0 opacity-[0.32] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#2e5b3e 0.85px, transparent 0.85px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Animated floating emerald & mint ambient orbs */}
      <div className="crest-orb-1 absolute -top-36 -left-36 w-[520px] h-[520px] rounded-full bg-gradient-to-br from-[#52ab76]/30 via-[#2e6344]/15 to-transparent blur-3xl pointer-events-none" />
      <div className="crest-orb-2 absolute -bottom-40 -right-36 w-[540px] h-[540px] rounded-full bg-gradient-to-tl from-[#1d442d]/25 via-[#52ab76]/20 to-transparent blur-3xl pointer-events-none" />
      <div className="crest-orb-3 absolute top-1/2 left-1/2 w-[620px] h-[620px] rounded-full bg-gradient-to-tr from-emerald-300/25 via-teal-200/15 to-transparent blur-3xl pointer-events-none" />

      {/* Subtle floating geometric rings */}
      <div className="crest-orb-2 absolute top-12 right-[12%] w-40 h-40 rounded-full border border-[#2e5b3e]/10 pointer-events-none hidden md:block" />
      <div className="crest-orb-1 absolute bottom-14 left-[10%] w-28 h-28 rounded-full border border-[#52ab76]/15 pointer-events-none hidden md:block" />

      <div className="relative z-10 w-full flex items-center justify-center">
        {children}
      </div>
    </div>
  );
}
