import { useAuth } from "../../../context/auth/AuthContext";
import { MyWelcome } from "./dashboard/welcome";
import { Scheduler } from "./dashboard/mainsplit_components/listsheduler";

export function MyDashboard() {
  const { user, loading } = useAuth();

  if (loading) return <p className="p-space-lg text-text-muted">Loading your dashboard…</p>;
  if (!user) return <p className="p-space-lg text-text-muted">Sign in to view your dashboard.</p>;

  return (
    <div className="space-y-space-lg">
      <MyWelcome user={user} />
      <Scheduler />
    </div>
  );
}
