'use client';
import { useUnsavedChanges } from '@/context/unsaved-changes-context';
import Link, { type LinkProps } from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';

type SafeLinkProps = Omit<React.ComponentProps<'a'>, 'href'> & LinkProps;

export const SafeLink = ({ href, onClick, ...props }: SafeLinkProps) => {
  const { isDirty, prompt, setIsDirty } = useUnsavedChanges();
  const router = useRouter();

  const handleClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isDirty) {
      e.preventDefault();
      const confirmed = await prompt();
      if (confirmed) {
        setIsDirty(false);
        router.push(href.toString());
      }
    } else {
        onClick?.(e);
    }
  };

  return <Link href={href} onClick={handleClick} {...props} />;
};
