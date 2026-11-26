import React from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import usePageMeta from '../../hooks/usePageMeta';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, Reveal, SupportBlock, GREEN } from './Shared';
import { POSTS } from '../../config/siteConfig';

const fmt = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

export const BlogIndex = () => {
  usePageMeta("Guides and news", "Plain-language guides to EV charging, hosting chargers and fleet charging from the ChargeWay team.");
  const navigate = useNavigate();
  const [lead, ...rest] = POSTS;
  return (
    <div className="min-h-screen bg-[#050807] text-white">
      <MarketingNav />
      <Wrap className="pt-32 pb-16">
        <h1 style={{ fontSize: "clamp(2.2rem,5vw,4rem)" }} className="leading-[1.02] mb-10">Guides</h1>
        <button onClick={() => navigate(`/blog/${lead.slug}`)} className="text-left w-full rounded-3xl border border-white/10 p-8 md:p-12 hover:border-[#22E07A]/50 transition-colors" style={{ background: "linear-gradient(160deg, rgba(34,224,122,0.08), rgba(255,255,255,0.02))" }}>
          <p className="text-sm text-slate-400">{fmt(lead.date)} · {lead.read} read</p>
          <h2 className="text-3xl md:text-5xl mt-3 max-w-3xl leading-[1.05]">{lead.title}</h2>
          <p className="text-slate-300 mt-4 max-w-xl">{lead.summary}</p>
        </button>
        <div className="grid md:grid-cols-3 gap-5 mt-5">
          {rest.map((p, i) => <Reveal key={p.slug} delay={i * 0.06}><button onClick={() => navigate(`/blog/${p.slug}`)} className="h-full w-full text-left rounded-2xl border border-white/10 p-6 hover:border-[#22E07A]/50 transition-colors" style={{ background: "rgba(255,255,255,0.025)" }}>
            <p className="text-xs text-slate-500">{fmt(p.date)} · {p.read} read</p><h3 className="text-xl mt-2 leading-snug">{p.title}</h3><p className="text-slate-400 text-sm mt-3">{p.summary}</p></button></Reveal>)}
        </div>
      </Wrap>
      <SupportBlock /><MarketingFooter />
    </div>
  );
};

export const BlogPost = () => {
  const { slug } = useParams(); const navigate = useNavigate();
  const post = POSTS.find(p => p.slug === slug);
  usePageMeta(post?.title, post?.summary);
  if (!post) return <Navigate to="/blog" replace />;
  return (
    <div className="min-h-screen bg-[#050807] text-white">
      <MarketingNav />
      <article className="max-w-2xl mx-auto px-6 pt-32 pb-16">
        <button onClick={() => navigate("/blog")} className="text-sm text-slate-400 hover:text-white mb-6">Back to guides</button>
        <h1 className="leading-[1.05]" style={{ fontSize: "clamp(2rem,4.5vw,3.2rem)" }}>{post.title}</h1>
        <p className="text-sm text-slate-500 mt-3 mb-10">{fmt(post.date)} · {post.read} read</p>
        <div className="space-y-5 text-slate-300 text-lg leading-relaxed">
          {post.body.map(([t, c], i) => t === "h" ? <h2 key={i} className="text-white text-2xl pt-4">{c}</h2>
            : t === "ul" ? <ul key={i} className="space-y-2 pl-5 list-disc marker:text-[#22E07A]">{c.map(x => <li key={x}>{x}</li>)}</ul>
            : <p key={i}>{c}</p>)}
        </div>
        <div className="mt-12 rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <p className="text-white text-lg">Ready to try it?</p>
          <button onClick={() => navigate("/chargers")} className="mt-3 px-6 py-2.5 rounded-xl text-sm" style={{ background: `linear-gradient(135deg, ${GREEN}, #12B5CB)`, color: "#04130B" }}>Find a charger</button>
        </div>
      </article>
      <MarketingFooter />
    </div>
  );
};
