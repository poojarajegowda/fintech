import { useState } from "react";
import api from "../api/axiosInstance.js";
import FeedbackToast from "./FeedbackToast.jsx";

const input = "mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50";

export default function EditProfile({ dialog, user, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      const { data } = await api.patch("/auth/me", {
        first_name: form.get("first_name").trim(),
        last_name: form.get("last_name").trim(),
      });
      onSaved(data.data);
      dialog.current.close();
      setNotice("Profile updated.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <FeedbackToast message={notice} onDismiss={() => setNotice("")} />
    <dialog ref={dialog} aria-labelledby="profile-title" onCancel={event => { if (saving) event.preventDefault(); }}
      onClose={event => { event.currentTarget.querySelector("form").reset(); setError(""); }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/40">
      <form onSubmit={save}>
        <h2 id="profile-title" className="text-xl font-bold">Edit profile</h2>
        <p className="mt-1 text-sm text-slate-500">Your name appears across all your workspaces.</p>
        <fieldset disabled={saving} className="mt-6 grid gap-4 text-sm font-semibold sm:grid-cols-2">
          <label>First name
            <input className={input} name="first_name" autoComplete="given-name" defaultValue={user.first_name} maxLength={100} required />
          </label>
          <label>Last name
            <input className={input} name="last_name" autoComplete="family-name" defaultValue={user.last_name || ""} maxLength={50} required />
          </label>
          <label className="sm:col-span-2">Sign-in email
            <input className={input + " bg-slate-50 text-slate-500"} value={user.email} readOnly />
          </label>
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-3 text-sm font-semibold">
          <button type="button" disabled={saving} onClick={() => dialog.current.close()} className="rounded-xl border border-slate-200 px-4 py-2.5 hover:bg-slate-50">Cancel</button>
          <button disabled={saving} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-white hover:bg-indigo-700 disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </form>
    </dialog>
  </>;
}
