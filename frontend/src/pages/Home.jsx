import NotificationBell from "../components/NotificationBell.jsx";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";


const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {children}
  </svg>
)

const Home = () => {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [user, setUser] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const navigate = useNavigate();


  
  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const response = await axiosInstance.get("/auth/me");
        console.log(response)
        setUser(response.data.data);
        const orgs = await axiosInstance.get("/organizations");
        setOrganizationId(orgs.data.data?.[0]?.id || "");
      } catch (error) {
        if (error.response?.status === 401) {
          navigate("/login", { replace: true });
        }
      }
    };

    fetchCurrentUser();
  }, [navigate]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError("");

    try {
      await axiosInstance.post("http://localhost:3000/auth/logout",{});
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(
        error.response?.data?.message || "Could not sign out. Please try again.",
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <div className="mx-auto min-h-screen max-w-[1600px] px-5 py-6 sm:px-8 lg:px-10 lg:py-9">
        <header className="flex items-center justify-between gap-4">
          <a href="/home" className="flex items-center gap-3" aria-label="Fintech home">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#172554] text-sm font-black text-cyan-300 shadow-lg shadow-blue-950/15">F</span>
            <span className="text-lg font-bold tracking-tight">Fintech<span className="text-indigo-600">.</span></span>
          </a>
          <div className="flex items-center gap-3"><NotificationBell organizationId={organizationId} /><button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-60"
          >
            <Icon><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></Icon>
            <span className="hidden sm:inline">{isLoggingOut ? "Signing out…" : "Sign out"}</span>
          </button></div>
        </header>

        <section className="mt-10">
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Welcome {user?.first_name || "there"}
          </h1>
          <Link to="/organizations" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700">
            Manage organizations <span aria-hidden="true">→</span>
          </Link>
        </section>
        {logoutError && (
          <FeedbackToast message={logoutError} type="error" onDismiss={() => setLogoutError("")} />
        )}
      </div>
    </main>
  );
};

export default Home
