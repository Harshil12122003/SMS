import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';

export const metadata: Metadata = {
  title: 'BAPS Sabha Management System',
  description: 'Multi-Mandal Sabha, Attendance & Karyakar Management Platform',
  icons: {
    icon: '/baps-logo.jpg',
    apple: '/baps-logo.jpg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFFDF9] text-[#231F20] antialiased dark:bg-[#0F1115] dark:text-stone-100">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
