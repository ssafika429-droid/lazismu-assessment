import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/auth";
import Alert from "./Alert";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, status, authError, refreshSession } = useAuth();
  const location = useLocation();

  if (status === "checking") {
    return <p role="status" style={{ padding: 24 }}>Memeriksa sesi pengguna...</p>;
  }

  if (status === "error") {
    return (
      <main style={{ padding: 24 }}>
        <Alert variant="error">{authError}</Alert>
        <button type="button" onClick={refreshSession}>Coba periksa sesi lagi</button>
      </main>
    );
  }

  if (status !== "authenticated" || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Password sementara wajib diganti dulu; halaman lain tidak boleh dibuka (server juga menolaknya).
  if (user.must_change_password && location.pathname !== "/ganti-password") {
    return <Navigate to="/ganti-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const dashboard = {
      sda: "/dashboard",
      kadiv: "/kadiv/dashboard",
      manager: "/manager/dashboard",
    }[user.role];
    return dashboard ? <Navigate to={dashboard} replace /> : <Navigate to="/login" replace />;
  }

  return children;
}