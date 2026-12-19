'use client';

import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import type { CompanyProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';
import { useEffect } from 'react';

export default function DynamicFavicon() {
  const firestore = useFirestore();

  const companyProfileRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'companyProfile', 'main');
  }, [firestore]);
  
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  useEffect(() => {
    const faviconUrl = companyProfile?.faviconUrl;
    
    // Find the existing favicon link element
    let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
    
    // If it doesn't exist, create one
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.getElementsByTagName('head')[0].appendChild(link);
    }
    
    // Set the href to the new favicon URL or back to the default CREST logo
    if (faviconUrl) {
      link.removeAttribute('type');
      link.href = faviconUrl;
    } else {
      link.type = 'image/svg+xml';
      link.href = '/icon.svg';
    }

  }, [companyProfile]);

  return null; // This component doesn't render anything
}
