import { StaffLoginForm } from './login-form';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = {
  title: 'Staff sign-in · Mini Splash',
};

export default function StaffLoginPage() {
  return (
    <div className="shell admin-shell staff-login">
      <main className="admin">
        <div className="wrap">
          <div className="login-intro"><img src="/assets/brand-logo.png" alt="Mini Splash"/><h1>Staff sign-in</h1><p>Manage bookings, packages and availability.</p></div>
          <StaffLoginForm />
        </div>
      </main>
    </div>
  );
}
