import { tagline } from "../brand.js";
import FirmoraLogo from "../components/FirmoraLogo.jsx";
import NotificationBell from "../components/NotificationBell.jsx";
import { useEffect, useState } from "react";
import { PendingInvitations } from "./WorkspaceSetup.jsx";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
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
  const { invitations, onJoined } = useOutletContext();
  const [organizations, setOrganizations] = useState([]);
  const personal = organizations.find(org => org.is_personal);
  const organizationId = personal?.id || organizations[0]?.id;
  const navigate = useNavigate();


  
  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const response = await axiosInstance.get("/auth/me");
        setUser(response.data.data);
        const orgs = await axiosInstance.get("/organizations");
        setOrganizations(orgs.data.data || []);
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
      await axiosInstance.post("/auth/logout",{});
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
          <a href="/home" className="flex items-center gap-3" aria-label="Firmora home">
            <FirmoraLogo />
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
          <p className="mt-2 text-slate-600">{tagline}</p>
          {personal && (
            <div className="mt-8 max-w-3xl rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold">Personal workspace</h2>
              <p className="mt-1 text-sm text-slate-500">Only you can access this workspace.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {["clients", "cases", "tasks"].map(area => (
                  <Link key={area} to={`/${area}?organization=${personal.id}`} className="rounded-xl bg-indigo-50 p-4 font-semibold capitalize text-indigo-700 hover:bg-indigo-100">{area} →</Link>
                ))}
              </div>
            </div>
          )}
          <PendingInvitations invitations={invitations} onJoined={onJoined} />
          <Link to="/organizations" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700">
            {personal && organizations.length === 1 ? "Create an organization" : "Manage organizations"} <span aria-hidden="true">→</span>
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
