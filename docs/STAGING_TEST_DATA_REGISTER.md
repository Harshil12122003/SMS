# Staging Test Data Register

No staging test records have been created yet because no staging Supabase project is connected.

When staging is connected, record all synthetic test-only IDs created during Phase 8 here (never use real Haribhakto personal data):
- **Test Mandals**: `staging-mandal-a`, `staging-mandal-b`
- **Test Identities**:
  - Platform Super Admin (`staging-superadmin@example.org`)
  - Mandal A Nirikshak (`staging-nirikshak-a@example.org`)
  - Mandal A Karyakar A & B (`staging-karyakar-a1@example.org`, `staging-karyakar-a2@example.org`)
  - Mandal B Nirikshak & Karyakar (`staging-nirikshak-b@example.org`, `staging-karyakar-b1@example.org`)
- **Cleanup Rule**: Delete only records tagged/created by the staging test suite; never delete historical attendance or operational records outside the test dataset.
