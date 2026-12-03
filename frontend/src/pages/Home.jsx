import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {children}
  </svg>
)

const navItems = [
  { label: "Overview", icon: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>, active: true },
  { label: "Transactions", icon: <><path d="M4 7h15M15 3l4 4-4 4M20 17H5m4 4-4-4 4-4" /></> },
  { label: "Cards", icon: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3" /></> },
  { label: "Analytics", icon: <><path d="M4 19V9m5 10V5m5 14v-7m5 7V3" /></> },
]

const transactions = [
  { name: "Apple Store", category: "Electronics", date: "Today, 10:42 AM", amount: "−$1,299.00", mark: "A", color: "bg-slate-950 text-white" },
  { name: "Salary deposit", category: "Income", date: "Today, 9:15 AM", amount: "+$4,850.00", mark: "↙", color: "bg-emerald-100 text-emerald-700", income: true },
  { name: "Whole Foods Market", category: "Groceries", date: "Yesterday, 6:30 PM", amount: "−$86.42", mark: "W", color: "bg-orange-100 text-orange-700" },
  { name: "Spotify Premium", category: "Subscription", date: "Yesterday, 8:00 AM", amount: "−$10.99", mark: "◖", color: "bg-green-100 text-green-700" },
]

const Home = () => {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const navigate = useNavigate();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError("");

    try {
      await axios.post("http://localhost:3000/auth/logout", {}, {
        withCredentials: true,
      });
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
    <div className="mx-auto flex min-h-screen max-w-[1600px]">
      <aside className="hidden w-[250px] shrink-0 flex-col border-r border-slate-200/80 bg-white px-5 py-7 lg:flex">
        <a href="/home" className="mb-12 flex items-center gap-3 px-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#172554] text-sm font-black text-cyan-300 shadow-lg shadow-blue-950/15">F</span>
          <span className="text-lg font-bold tracking-tight">Fintech<span className="text-indigo-600">.</span></span>
        </a>
        <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Workspace</p>
        <nav className="space-y-1">
          {navItems.map(({ label, icon, active }) => <a key={label} href="#" className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${active ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}>
            <Icon>{icon}</Icon>{label}{label === "Transactions" && <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">12</span>}
          </a>)}
        </nav>
        <div className="mt-auto rounded-2xl bg-[#101a3a] p-4 text-white">
          <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-200"><Icon className="h-4 w-4"><path d="M12 3v18m9-9H3" /></Icon></div>
          <p className="text-sm font-semibold">Build your savings</p>
          <p className="mt-1 text-xs leading-5 text-slate-300">Set a goal and make progress every day.</p>
          <button className="mt-4 w-full rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20">Explore goals <span className="ml-1">→</span></button>
        </div>
        <button className="mt-5 flex items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-50">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-200 to-cyan-100 text-xs font-bold text-indigo-800">JD</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">Jordan Davis</span><span className="block text-xs text-slate-400">Personal account</span></span>
          <span className="text-slate-400">···</span>
        </button>
      </aside>

      <section className="min-w-0 flex-1 px-5 py-6 sm:px-8 lg:px-10 lg:py-9">
        <header className="mb-9 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 lg:hidden"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554] font-black text-cyan-300">F</span><span className="font-bold">Fintech.</span></div>
          <div className="hidden lg:block"><p className="text-sm text-slate-500">Monday, October 21, 2024</p><h1 className="mt-1 text-2xl font-bold tracking-tight">Good morning, Jordan <span aria-hidden="true">✦</span></h1></div>
          <div className="ml-auto flex items-center gap-3">
            <button aria-label="Search" className="hidden h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 sm:flex"><Icon><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></Icon></button>
            <button aria-label="Notifications" className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300"><Icon><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></Icon><span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-rose-500" /></button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-60"
            >
              <Icon><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></Icon>
              <span className="hidden sm:inline">{isLoggingOut ? "Signing out…" : "Sign out"}</span>
            </button>
            <button className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700"><span className="text-lg leading-none">+</span><span className="hidden sm:inline">Add money</span></button>
          </div>
        </header>
        {logoutError && <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{logoutError}</p>}
        <div className="mb-7 lg:hidden"><p className="text-sm text-slate-500">Monday, October 21, 2024</p><h1 className="mt-1 text-2xl font-bold tracking-tight">Good morning, Jordan <span aria-hidden="true">✦</span></h1></div>

        <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
          <article className="relative overflow-hidden rounded-[26px] bg-[#172554] p-6 text-white shadow-xl shadow-indigo-950/10 sm:p-8">
            <div aria-hidden="true" className="absolute -right-20 -top-32 h-80 w-80 rounded-full border border-white/10" /><div aria-hidden="true" className="absolute -right-6 -top-24 h-64 w-64 rounded-full border border-white/10" /><div aria-hidden="true" className="absolute -bottom-36 right-20 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
            <div className="relative flex items-start justify-between"><div><p className="text-sm font-medium text-indigo-200">Total balance</p><div className="mt-3 flex items-center gap-3"><h2 className="text-3xl font-semibold tracking-tight sm:text-[40px]">$24,562<span className="text-indigo-200">.80</span></h2><button aria-label="Show balance" className="text-indigo-200"><Icon className="h-5 w-5"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></Icon></button></div></div><span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-100">•••• 4829</span></div>
            <div className="relative mt-7 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><span className="flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300"><span>↗</span> 12.8%</span><span className="text-indigo-200">vs. last month</span></div>
            <div className="relative mt-8 flex gap-3"><button className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-950 transition hover:bg-indigo-50">Send money <span className="ml-1">↗</span></button><button className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">Manage cards</button></div>
          </article>

          <article className="rounded-[26px] border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7">
            <div className="flex items-center justify-between"><div><p className="text-sm font-medium text-slate-500">Monthly spending</p><p className="mt-2 text-2xl font-bold tracking-tight">$3,240.50</p></div><button className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500">This month⌄</button></div>
            <div className="mt-6 flex h-[100px] items-end gap-2 sm:gap-3">{[{ d: 38, h: 45 }, { d: 51, h: 65 }, { d: 36, h: 52 }, { d: 67, h: 78 }, { d: 48, h: 60 }, { d: 84, h: 92, active: true }, { d: 56, h: 68 }].map((bar, index) => <div key={index} className="flex h-full flex-1 flex-col justify-end gap-2"><div className="flex h-full items-end overflow-hidden rounded-md bg-slate-100"><div className={`w-full rounded-md ${bar.active ? "bg-indigo-600" : "bg-indigo-200"}`} style={{ height: `${bar.h}%` }} /></div><span className="text-center text-[10px] font-medium text-slate-400">{["M", "T", "W", "T", "F", "S", "S"][index]}</span></div>)}</div>
            <p className="mt-4 text-xs text-slate-400"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-indigo-600" />$1,120.30 less than last month</p>
          </article>
        </div>

        <div className="mb-4 mt-9 flex items-end justify-between"><div><h2 className="text-lg font-bold tracking-tight">Quick overview</h2><p className="mt-1 text-sm text-slate-500">A snapshot of your finances</p></div><a href="#transactions" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">View insights <span aria-hidden="true">→</span></a></div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[{ label: "Income", amount: "$8,450.00", change: "+8.2%", icon: "↓", tone: "bg-emerald-50 text-emerald-600" }, { label: "Expenses", amount: "$3,240.50", change: "−2.4%", icon: "↗", tone: "bg-orange-50 text-orange-600" }, { label: "Savings", amount: "$5,209.50", change: "+12.8%", icon: "◈", tone: "bg-violet-50 text-violet-600" }].map((item) => <article key={item.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">{item.label}</span><span className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg font-semibold ${item.tone}`}>{item.icon}</span></div><div className="mt-4 flex items-end justify-between gap-2"><p className="text-2xl font-bold tracking-tight">{item.amount}</p><span className="mb-1 text-xs font-semibold text-emerald-600">{item.change}</span></div></article>)}
        </div>

        <section id="transactions" className="mt-9 overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5 sm:px-7"><div><h2 className="font-bold tracking-tight">Recent transactions</h2><p className="mt-1 text-xs text-slate-500">Your latest account activity</p></div><button className="rounded-lg px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50">See all <span aria-hidden="true">→</span></button></div>
          <div className="divide-y divide-slate-100">{transactions.map((transaction) => <div key={transaction.name} className="flex items-center gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:gap-4 sm:px-7"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${transaction.color}`}>{transaction.mark}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{transaction.name}</p><p className="mt-1 text-xs text-slate-400">{transaction.category} <span className="px-1">·</span>{transaction.date}</p></div><p className={`whitespace-nowrap text-sm font-semibold ${transaction.income ? "text-emerald-600" : "text-slate-900"}`}>{transaction.amount}</p></div>)}</div>
        </section>
        <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur lg:hidden">{navItems.map(({ label, icon, active }) => <a key={label} href="#" className={`flex flex-col items-center gap-1 py-1 text-[10px] font-medium ${active ? "text-indigo-600" : "text-slate-400"}`}><Icon className="h-5 w-5">{icon}</Icon>{label}</a>)}</nav>
        <div className="h-16 lg:hidden" />
      </section>
    </div>
  </main>
  );
};

export default Home
