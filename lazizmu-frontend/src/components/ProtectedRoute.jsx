import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/auth";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, status, authError, refreshSession } = useAuth();
  const location = useLocation();

  if (status === "checking") {
    return <p role="status" style={{ padding: 24 }}>Memeriksa sesi pengguna...</p>;
  }

  if (status === "error") {
    return (
      <main style={{ padding: 24 }}>
        <p role="alert">{authError}</p>
        <button type="button" onClick={refreshSession}>Coba periksa sesi lagi</button>
      </main>
    );
  }

  if (status !== "authenticated" || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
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