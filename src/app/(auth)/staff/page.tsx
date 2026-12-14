import { redirect } from 'next/navigation';

export default function StaffRootRedirectPage() {
  redirect('/staff/login');
}
