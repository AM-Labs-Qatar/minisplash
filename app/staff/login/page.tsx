import { StaffLoginForm } from './login-form';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = {
  title: 'Staff sign-in · Mini Splash',
};

export default function StaffLoginPage() {
  return (
    <div className="shell admin-shell">
      <main className="admin">
        <div className="wrap">
          <h1>Staff sign-in</h1>
          <StaffLoginForm />
        </div>
      </main>
    </div>
  );
}
