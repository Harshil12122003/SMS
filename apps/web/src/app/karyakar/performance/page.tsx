'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function KaryakarPerformanceRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/karyakar/members');
  }, [router]);
  return null;
}
