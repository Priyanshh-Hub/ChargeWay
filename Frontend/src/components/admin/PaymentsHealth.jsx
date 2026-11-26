import React, { useState } from 'react';
import { api } from '../../api/api';
import { GlassCard, Btn } from '../ui/index';

// Admin → Pricing → "Online payments (Razorpay)". One click asks the server
// to check the keys and have Razorpay create a ₹1 test order (nothing is
// charged), then shows Razorpay's real answer in plain words.
const PaymentsHealth = () => {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const run = async () => {
    setLoading(true); setErr(''); setReport(null);
    const res = await api.get('/payments/diagnostics');
    if (res.ok) setReport(res.data); else setErr(res.error || "Couldn't run the check.");
    setLoading(false);
  };

  return (
    <GlassCard className="p-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-bold text-white">Online payments (Razorpay)</h3>
          <p className="text-slate-500 text-xs mt-1 max-w-md">
            Keys live in <code className="text-slate-300">Backend/.env</code> as RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET. After editing them, restart the backend, then run this check.
          </p>
        </div>
        <Btn onClick={run} loading={loading} className="text-sm px-5 py-2">Test Razorpay connection</Btn>
      </div>

      {err && <p className="text-red-400 text-sm mt-4">{err}</p>}

      {report && (
        <div className="mt-4 space-y-2" data-testid="payments-report" aria-live="polite">
          <p className="text-sm font-semibold" style={{ color: report.ok ? '#10b981' : '#f87171' }}>
            {report.ok ? '✅ Razorpay is connected and working' : '❌ Razorpay is not working yet'}
            {report.keyIdPreview && <span className="text-slate-500 font-normal"> · {report.keyIdPreview} · {report.mode} mode</span>}
          </p>
          {report.checks.map((c, i) => (
            <p key={i} className="text-xs leading-relaxed" style={{ color: c.ok ? '#94a3b8' : '#fbbf24' }}>
              {c.ok ? '✓' : '•'} {c.text}
              {c.detail && <span className="block text-slate-500 mt-0.5">Razorpay said: {c.detail}</span>}
            </p>
          ))}
        </div>
      )}
    </GlassCard>
  );
};

export default PaymentsHealth;
