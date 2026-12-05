'use client';

import React from 'react';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { ProfileView } from '@/components/profile/ProfileView';

export default function PlatformProfilePage() {
  return (
    <PlatformLayout title="My Profile" breadcrumb="Profile">
      <ProfileView />
    </PlatformLayout>
  );
}
