import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../../api/api';
import { isPasswordAcceptable } from '../../utils/passwordStrength';
import { GlassCard, PasswordInput, Btn, Alert, Spinner } from '../ui/index';
import Icon from '../ui/Icon';
import Logo from '../ui/Logo';

// Public page — the invitee isn't logged in (they have no password yet).
// The token in the URL is the only credential, and it's verified
// server-side before we even show the form, so an expired or tampered
// link fails immediately with a clear explanation rather than after
// someone has typed a password in.
const AcceptInvite = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token");

  const [checking, setChecking] = useState(true);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  // Once the account is activated, move on to login by itself (button still works).
  const [countdown, setCountdown] = useState(null);
  useEffect(() => {
    if (!done) return;
    setCountdown(4);
    const id = setInterval(() => setCountdown(c => (c === null ? c : c - 1)), 1000);
    return () => clearInterval(id);
  }, [done]);
  useEffect(() => { if (done && countdown === 0) navigate("/login"); }, [done, countdown, navigate]);

  useEffect(() => {
    if (!token) { setError("This link is missing its invitation token."); setChecking(false); return; }
    api.get(`/invitations/verify?token=${encodeURIComponent(token)}`).then(res => {
      if (res.ok) setInvite(res.data);
      else setError(res.error || "This invitation link is invalid or has expired.");
      setChecking(false);
    });
  }, [token]);

  const pwdOk = isPasswordAcceptable(password);
  const matches = password.length > 0 && password === confirm;

  const submit = async (e) => {
    e.preventDefault();
    if (!pwdOk || !matches) return;
    setSubmitting(true); setError("");
    const res = await api.post("/invitations/accept", { token, password });
    if (res.ok) setDone(true);
    else setError(res.error || "Couldn't activate your account. Please ask for a new invitation.");
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "#050807" }}>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="flex justify-center mb-6"><Logo size="lg" /></div>

        <GlassCard className="p-8">
          {checking ? (
            <div className="py-8 text-center"><Spinner /></div>
          ) : done ? (
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: "rgba(52,211,153,0.12)" }}>
                <Icon name="check" className="w-7 h-7 text-emerald-400" />
              </div>
              <h1 className="text-xl font-black text-white mb-1">Account activated</h1>
              <p className="text-slate-400 text-sm mb-6">You can now log in with your email and the password you just set.</p>
              <Btn onClick={() => navigate("/login")} className="w-full">Go to Login</Btn>
              {countdown !== null && countdown > 0 && <p className="text-slate-500 text-xs mt-3" aria-live="polite">Taking you to login in {countdown}s…</p>}
            </div>
          ) : !invite ? (
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: "rgba(248,113,113,0.12)" }}>
                <Icon name="warning" className="w-7 h-7 text-red-400" />
              </div>
              <h1 className="text-xl font-black text-white mb-1">Invitation not valid</h1>
              <p className="text-slate-400 text-sm mb-6">{error}</p>
              <Btn variant="outline" onClick={() => navigate("/login")} className="w-full">Back to Login</Btn>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <div>
                <h1 className="text-xl font-black text-white">Welcome, {invite.name.split(" ")[0]}</h1>
                <p className="text-slate-400 text-sm mt-1">
                  You've been invited to ChargeWay as a <span className="text-[#22E07A] font-semibold">{invite.role}</span>.
                  Choose a password to activate <span className="text-slate-300">{invite.email}</span>.
                </p>
              </div>

              <Alert message={error} />

              <PasswordInput label="Choose a password" value={password} onChange={e => setPassword(e.target.value)} showStrength required />
              <PasswordInput label="Confirm password" value={confirm} onChange={e => setConfirm(e.target.value)}
                error={confirm.length > 0 && !matches ? "Passwords don't match" : ""} required />

              <p className="text-slate-500 text-xs">
                Only you will know this password — the admin who invited you can't see it.
              </p>

              <Btn type="submit" loading={submitting} disabled={!pwdOk || !matches} className="w-full">
                Activate Account
              </Btn>
            </form>
          )}
        </GlassCard>
      </motion.div>
    </div>
  );
};

export default AcceptInvite;
