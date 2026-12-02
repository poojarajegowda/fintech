import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./useAuth";

const RequireAuth = ({ children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-slate-500">Checking your session…</main>;
  }

  return user ? children : <Navigate to="/login" replace state={{ from: location }} />;
};

export default RequireAuth;
