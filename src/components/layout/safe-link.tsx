'use client';
import { useUnsavedChanges } from '@/context/unsaved-changes-context';
import Link, { type LinkProps } from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';

type SafeLinkProps = Omit<React.ComponentProps<'a'>, 'href'> & LinkProps;

export const SafeLink = ({ href, onClick, ...props }: SafeLinkProps) => {
  const { isDirty, setIsDirty, showPrompt } = useUnsavedChanges();
  const router = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isDirty) {
      e.preventDefault();
      
      const onConfirm = () => {
        setIsDirty(false);
        if (onClick) onClick(e);
        router.push(href.toString());
      };
      
      showPrompt(onConfirm);
      
    } else {
      if (onClick) onClick(e);
    }
  };

  return <Link href={href} onClick={handleClick} {...props} />;
};
