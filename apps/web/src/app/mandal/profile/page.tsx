'use client';

import React from 'react';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { ProfileView } from '@/components/profile/ProfileView';

export default function MandalProfilePage() {
  return (
    <MandalLayout title="My Profile" breadcrumb="Profile">
      <ProfileView />
    </MandalLayout>
  );
}
