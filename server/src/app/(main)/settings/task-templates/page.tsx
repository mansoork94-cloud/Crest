'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RedirectTaskTemplatesPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/settings/work-scopes');
  }, [router]);

  return null;
}
