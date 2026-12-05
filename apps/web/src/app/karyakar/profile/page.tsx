'use client';

import React from 'react';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { ProfileView } from '@/components/profile/ProfileView';

export default function KaryakarProfilePage() {
  return (
    <KaryakarLayout title="My Profile" breadcrumb="My Profile">
      <ProfileView />
    </KaryakarLayout>
  );
}
