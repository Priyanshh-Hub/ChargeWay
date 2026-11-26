import React, { useState, useEffect } from 'react';
import { api } from '../../api/api';
import { GlassCard, Btn } from '../ui/index';

export const StarRating = ({ value, onChange, readonly = false }) => (
  <div className="flex gap-1">
    {[1, 2, 3, 4, 5].map(star => (
      <button key={star} type="button" aria-label={`${star} star${star>1?"s":""}`} onClick={() => !readonly && onChange && onChange(star)}
        className={`text-2xl transition-transform ${readonly ? "cursor-default" : "hover:scale-110 cursor-pointer"}`}
        style={{ color: star <= value ? "#fbbf24" : "rgba(255,255,255,0.15)" }}>★</button>
    ))}
  </div>
);

// Opens Google Maps turn-by-turn navigation
export const navigateToStation = (station) => {
  if (station.lat && station.lng) {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}&travelmode=driving`, '_blank');
  } else if (station.address) {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(station.address)}&travelmode=driving`, '_blank');
  }
};

// A single review, plus the station's reply if there is one, plus a reply
// form for the station's own manager (or an admin) to respond.
export const ReviewCard = ({ review, station, user, onReplied }) => {
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const canReply =
    user && (user.role === "Admin" ||
      (user.role === "Station Manager" && String(station.managerId?._id || station.managerId) === String(user._id)));

  const submitReply = async () => {
    if (!replyText.trim()) return;
    setSaving(true); setError("");
    const res = await api.put(`/reviews/${review._id}/reply`, { text: replyText.trim() });
    if (res.ok) { onReplied(res.data.review); setReplying(false); setReplyText(""); }
    else setError(res.error || "Couldn't post reply");
    setSaving(false);
  };

  return (
    <div className="p-4 rounded-xl border border-white/10" style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black"
            style={{ background: "linear-gradient(135deg,#12B5CB,#22E07A)" }}>
            {(review.userId?.name || "U")[0]}
          </div>
          <div>
            <p className="text-white font-semibold text-sm">{review.userId?.name || "User"}</p>
            <p className="text-slate-500 text-xs">{new Date(review.createdAt).toLocaleDateString()}</p>
          </div>
        </div>
        <StarRating value={review.rating} readonly />
      </div>
      {review.comment && <p className="text-slate-300 text-sm ml-10 mb-2">{review.comment}</p>}

      {review.ownerReply?.text && (
        <div className="ml-10 mt-2 p-3 rounded-lg border-l-2" style={{ background: "rgba(34,224,122,0.05)", borderColor: "#22E07A" }}>
          <p className="text-[#22E07A] text-xs font-bold mb-1">Response from {station.name}</p>
          <p className="text-slate-300 text-sm">{review.ownerReply.text}</p>
        </div>
      )}

      {canReply && !review.ownerReply?.text && (
        <div className="ml-10 mt-2">
          {!replying ? (
            <button onClick={() => setReplying(true)} className="text-xs font-semibold text-[#22E07A] hover:text-[#7CF2AE]">
              Reply as station owner
            </button>
          ) : (
            <div className="space-y-2">
              {error && <p className="text-red-400 text-xs">{error}</p>}
              <textarea value={replyText} onChange={e => setReplyText(e.target.value)} rows={2} maxLength={500}
                placeholder="Write a public reply..."
                className="w-full rounded-lg px-3 py-2 text-white text-sm outline-none border resize-none"
                style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              <div className="flex gap-2">
                <Btn onClick={submitReply} loading={saving} disabled={!replyText.trim()} className="text-xs py-1.5 px-3">Post Reply</Btn>
                <Btn variant="ghost" onClick={() => { setReplying(false); setReplyText(""); }} className="text-xs py-1.5 px-3">Cancel</Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Reviews panel for a station manager / admin. Lives on the Manager
// Dashboard (Station Manager -> Dashboard -> "Rider Reviews") because the
// rider-facing station page is User-only. Reads the same /api/reviews
// endpoints; replying is enforced server-side to the station's own manager.
export const ManagerReviews = ({ station, user }) => {
  const [reviews, setReviews] = useState([]);
  const [avg, setAvg] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const id = station?._id;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true);
    api.get(`/reviews/${id}`).then(res => {
      if (!alive) return;
      if (res.ok) { setReviews(res.data.reviews || []); setAvg(res.data.averageRating || 0); setTotal(res.data.totalReviews || 0); }
      setLoading(false);
    });
    return () => { alive = false; };
  }, [id]);

  if (!station) return null;
  const unanswered = reviews.filter(r => !r.ownerReply?.text).length;

  return (
    <GlassCard className="p-6">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div>
          <h3 className="font-bold text-white">⭐ Rider Reviews</h3>
          <p className="text-slate-500 text-xs mt-0.5">{station.name}{unanswered > 0 ? ` · ${unanswered} awaiting your reply` : ""}</p>
        </div>
        {total > 0 && (
          <div className="text-right">
            <p className="text-2xl font-black text-yellow-400 leading-none">{avg}</p>
            <p className="text-slate-500 text-xs">{total} review{total === 1 ? "" : "s"}</p>
          </div>
        )}
      </div>
      {loading ? (
        <div className="h-16 rounded-xl animate-pulse bg-white/5" />
      ) : reviews.length === 0 ? (
        <p className="text-slate-400 text-sm">No reviews yet. Riders can review after completing a charging session here.</p>
      ) : (
        <div className="space-y-4">
          {reviews.map(r => (
            <ReviewCard key={r._id} review={r} station={station} user={user}
              onReplied={updated => setReviews(prev => prev.map(rv => rv._id === updated._id ? { ...rv, ...updated, userId: rv.userId } : rv))} />
          ))}
        </div>
      )}
    </GlassCard>
  );
};
