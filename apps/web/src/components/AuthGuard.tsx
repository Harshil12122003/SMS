'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { MandalRole, PlatformRole } from '@baps-sabha/shared';
import { useAuth } from '@/context/AuthContext';

interface AuthGuardProps {
  children: React.ReactNode;
  requiredPlatformRole?: PlatformRole;
  requiredMandalRoles?: MandalRole[];
}

export function AuthGuard({
  children,
  requiredPlatformRole,
  requiredMandalRoles,
}: AuthGuardProps) {
  const router = useRouter();
  const { loading, session, me, selectedMandal } = useAuth();

  useEffect(() => {
    if (loading) return;

    if (!session || !me) {
      router.replace('/login');
      return;
    }

    if (requiredPlatformRole) {
      if (!me.platformRoles.includes(requiredPlatformRole)) {
        router.replace('/access-denied');
      }
      return;
    }

    if (requiredMandalRoles && requiredMandalRoles.length > 0) {
      if (!selectedMandal) {
        const activeCount = me.mandalMemberships.filter(
          (m) => m.membershipStatus === 'ACTIVE' && m.mandalStatus === 'ACTIVE'
        ).length;
        router.replace(activeCount > 0 ? '/select-mandal' : '/access-denied');
        return;
      }

      if (
        selectedMandal.membershipStatus !== 'ACTIVE' ||
        selectedMandal.mandalStatus !== 'ACTIVE' ||
        !requiredMandalRoles.includes(selectedMandal.role)
      ) {
        router.replace('/access-denied');
      }
    }
  }, [loading, me, requiredMandalRoles, requiredPlatformRole, router, selectedMandal, session]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">Verifying session...</p>
      </div>
    );
  }

  if (!session || !me) {
    return null;
  }

  if (requiredPlatformRole && !me.platformRoles.includes(requiredPlatformRole)) {
    return null;
  }

  if (
    requiredMandalRoles &&
    (!selectedMandal || !requiredMandalRoles.includes(selectedMandal.role))
  ) {
    return null;
  }

  return <>{children}</>;
}
