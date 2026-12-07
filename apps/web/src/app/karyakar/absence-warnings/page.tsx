'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function KaryakarAbsenceWarningsRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/karyakar/members?filter=warnings');
  }, [router]);
  return null;
}
