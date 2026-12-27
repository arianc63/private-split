import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { anomaPay, type PayStep } from "./anomapay";
import { loadSplits, saveSplits } from "./store";
import { fmt, uid, type Currency, type Participant, type PayLinkPayload, type Split } from "./types";

/* ---------- routing (hash-based so payment links work anywhere) ---------- */
type Route =
  | { name: "home" }
  | { name: "new" }
  | { name: "split"; id: string }
  | { name: "pay"; payload: PayLinkPayload | null };

function parseRoute(): Route {
  const hash = window.location.hash.replace(/^#/, "") || "/";
  if (hash === "/" || hash === "") return { name: "home" };
  if (hash === "/new") return { name: "new" };
  const splitMatch = hash.match(/^\/split\/(.+)$/);
  if (splitMatch) return { name: "split", id: splitMatch[1] };
  const payMatch = hash.match(/^\/pay\/(.+)$/);
  if (payMatch) {
    try {
      const json = decodeURIComponent(escape(atob(payMatch[1].replace(/-/g, "+").replace(/_/g, "/"))));
      return { name: "pay", payload: JSON.parse(json) as PayLinkPayload };
    } catch {
      return { name: "pay", payload: null };
    }
  }
  return { name: "home" };
}

const go = (path: string) => {
  window.location.hash = path;
};

function payLink(split: Split, p: Participant): string {
  const payload: PayLinkPayload = {
    v: 1,
    splitId: split.id,
    participantId: p.id,
    title: split.title,
    organizer: split.organizer,
    participantName: p.name,
    share: p.share,
    currency: split.currency,
    payAddress: split.payAddress,
    note: split.note,
  };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${window.location.origin}${window.location.pathname}#/pay/${b64}`;
}

const trunc = (s: string, n = 28) => (s.length > n ? `${s.slice(0, n)}…${s.slice(-6)}` : s);

/* ---------- small components ---------- */
function Qr({ text, size = 168 }: { text: string; size?: number }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(text, { width: size * 2, margin: 1, color: { dark: "#10131f", light: "#ffffff" } })
      .then(setSrc)
      .catch(() => setSrc(""));
  }, [text, size]);
  return src ? <img className="qr" src={src} width={size} height={size} alt="Payment QR code" /> : <div className="qr qr-empty" style={{ width: size, height: size }} />;
}

function CopyButton({ text, label = "Copy link" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => undefined);
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

function Progress({ split }: { split: Split }) {
  const paid = split.participants.filter((p) => p.status === "paid");
  const collected = paid.reduce((a, p) => a + p.share, 0);
  const pct = split.total > 0 ? Math.min(100, Math.round((collected / split.total) * 100)) : 0;
  return (
    <div>
      <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
      <div className="progress-meta">
        <span>{fmt(collected, split.currency)} collected</span>
        <span>{paid.length}/{split.participants.length} paid · {pct}%</span>
      </div>
    </div>
  );
}

function DemoBanner() {
  return (
    <div className="demo-banner">
      <strong>Demo mode.</strong> Organizer Pay Addresses are generated with the real
      Anoma App SDK keyring in your browser. Shielded settlement is simulated —
      AnomaPay backend access requires Heliax-issued credentials, so no funds move
      and no transaction hashes are faked.
    </div>
  );
}

/* ---------- app ---------- */
export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute);
  const [splits, setSplits] = useState<Split[]>(loadSplits);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => saveSplits(splits), [splits]);

  // Give seeded splits a real SDK Pay Address on first run.
  useEffect(() => {
    const missing = splits.filter((s) => !s.payAddress);
    if (missing.length === 0) return;
    (async () => {
      const filled = await Promise.all(
        missing.map(async (s) => ({ id: s.id, ...(await anomaPay.createOrganizerIdentity()) })),
      );
      setSplits((prev) =>
        prev.map((s) => {
          const f = filled.find((x) => x.id === s.id);
          return f ? { ...s, payAddress: f.payAddress, payAddressIsReal: f.isReal } : s;
        }),
      );
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSplit = (id: string, fn: (s: Split) => Split) =>
    setSplits((prev) => prev.map((s) => (s.id === id ? fn(s) : s)));

  return (
    <div className="shell">
      <header className="topbar">
        <button className="brand" onClick={() => go("/")}>
          <span className="brand-mark" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><path d="M8.5 12.5l2.5 2.5 4.5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </span>
          Private Split
        </button>
        <span className="topbar-tag">AnomaPay · BNB Chain</span>
        <button className="btn btn-primary btn-sm" onClick={() => go("/new")}>New split</button>
      </header>

      {route.name === "home" && <Home splits={splits} />}
      {route.name === "new" && (
        <CreateSplit
          onCreate={(s) => {
            setSplits((prev) => [s, ...prev]);
            go(`/split/${s.id}`);
          }}
        />
      )}
      {route.name === "split" && (
        <SplitDetail
          split={splits.find((s) => s.id === route.id)}
          update={(fn) => updateSplit(route.id, fn)}
          onDelete={() => {
            setSplits((prev) => prev.filter((s) => s.id !== route.id));
            go("/");
          }}
        />
      )}
      {route.name === "pay" && (
        <PayScreen
          payload={route.payload}
          localSplit={route.payload ? splits.find((s) => s.id === route.payload!.splitId) : undefined}
          onPaid={(receiptId, paidAt) => {
            if (!route.payload) return;
            updateSplit(route.payload.splitId, (s) => ({
              ...s,
              participants: s.participants.map((p) =>
                p.id === route.payload!.participantId
                  ? { ...p, status: "paid" as const, paidAt, receiptId }
                  : p,
              ),
            }));
          }}
        />
      )}

      <footer className="footer">
        Built for the BNB Chain Privacy Hackathon — AnomaPay track. Split the bill,
        not your privacy.
      </footer>
    </div>
  );
}

/* ---------- home ---------- */
function Home({ splits }: { splits: Split[] }) {
  return (
    <main>
      <section className="hero">
        <h1>Split the bill.<br /><span className="hero-accent">Not your privacy.</span></h1>
        <p>
          Create a group split, send each person their own payment link or QR, and
          let them pay their share through AnomaPay's shielded pool. You see who
          paid — the chain sees no sender, no receiver, no amount.
        </p>
        <div className="hero-actions">
          <button className="btn btn-primary" onClick={() => go("/new")}>Create a split</button>
          <a className="btn btn-ghost" href="https://docs.anoma.net/build-simple-app" target="_blank" rel="noreferrer">How AnomaPay works</a>
        </div>
      </section>

      <section className="steps">
        {[
          ["1 · Create", "Title, total, participants. Equal or custom shares — rent, dinner, gift pools, team expenses."],
          ["2 · Share", "Every participant gets a personal link + QR with only their share. No wallet address exposed."],
          ["3 · Settle privately", "Shares land shielded in the organizer's Pay Address. Dashboard shows paid / pending, nothing more."],
        ].map(([t, d]) => (
          <div className="step-card" key={t}><h3>{t}</h3><p>{d}</p></div>
        ))}
      </section>

      <DemoBanner />

      <section>
        <h2 className="section-title">Your splits</h2>
        {splits.length === 0 && <p className="muted">No splits yet — create your first one.</p>}
        <div className="split-grid">
          {splits.map((s) => (
            <button key={s.id} className="split-card" onClick={() => go(`/split/${s.id}`)}>
              <div className="split-card-head">
                <strong>{s.title}</strong>
                <span className={`badge badge-${s.status}`}>{s.status}</span>
              </div>
              <div className="muted">{fmt(s.total, s.currency)} · {s.participants.length} people</div>
              <Progress split={s} />
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

/* ---------- create ---------- */
interface DraftParticipant { id: string; name: string; share: string }

function CreateSplit({ onCreate }: { onCreate: (s: Split) => void }) {
  const [title, setTitle] = useState("");
  const [organizer, setOrganizer] = useState("You");
  const [currency, setCurrency] = useState<Currency>("USDT");
  const [total, setTotal] = useState("120");
  const [note, setNote] = useState("");
  const [people, setPeople] = useState<DraftParticipant[]>([
    { id: uid(), name: "", share: "" },
    { id: uid(), name: "", share: "" },
    { id: uid(), name: "You", share: "" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const totalNum = parseFloat(total) || 0;
  const sharesSum = people.reduce((a, p) => a + (parseFloat(p.share) || 0), 0);
  const balanced = Math.abs(sharesSum - totalNum) < 0.005 && totalNum > 0;

  const splitEqually = () => {
    if (totalNum <= 0 || people.length === 0) return;
    const each = Math.floor((totalNum / people.length) * 100) / 100;
    const remainder = Math.round((totalNum - each * people.length) * 100) / 100;
    setPeople(people.map((p, i) => ({ ...p, share: String(i === 0 ? each + remainder : each) })));
  };

  const submit = async () => {
    if (!title.trim()) return setError("Give the split a title.");
    if (people.some((p) => !p.name.trim())) return setError("Every participant needs a name.");
    if (!balanced) return setError(`Shares add up to ${sharesSum} but the total is ${totalNum}. Use “Split equally” or adjust.`);
    setBusy(true);
    setError("");
    const identity = await anomaPay.createOrganizerIdentity();
    onCreate({
      id: uid(),
      title: title.trim(),
      note: note.trim() || undefined,
      organizer: organizer.trim() || "You",
      currency,
      total: totalNum,
      payAddress: identity.payAddress,
      payAddressIsReal: identity.isReal,
      status: "open",
      createdAt: new Date().toISOString(),
      participants: people.map((p) => ({
        id: p.id,
        name: p.name.trim(),
        share: parseFloat(p.share) || 0,
        status: "pending" as const,
      })),
    });
  };

  return (
    <main className="narrow">
      <button className="btn btn-ghost btn-sm" onClick={() => go("/")}>← Back</button>
      <h1 className="page-title">Create a split</h1>
      <p className="muted">A fresh AnomaPay keyring and Pay Address are generated in your browser for this split — participants pay into it shielded, never to your wallet address.</p>

      <div className="card form">
        <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Team dinner, rent, gift pool…" /></label>
        <div className="form-row">
          <label>Organizer<input value={organizer} onChange={(e) => setOrganizer(e.target.value)} /></label>
          <label>Total
            <div className="input-group">
              <input type="number" min="0" step="any" value={total} onChange={(e) => setTotal(e.target.value)} />
              <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
                <option>USDT</option><option>USDC</option><option>BNB</option>
              </select>
            </div>
          </label>
        </div>
        <label>Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is this for?" /></label>

        <div className="form-head">
          <h3>Participants &amp; shares</h3>
          <button className="btn btn-ghost btn-sm" onClick={splitEqually}>Split equally</button>
        </div>
        {people.map((p, i) => (
          <div className="person-row" key={p.id}>
            <input placeholder={`Person ${i + 1}`} value={p.name} onChange={(e) => setPeople(people.map((x) => x.id === p.id ? { ...x, name: e.target.value } : x))} />
            <input type="number" min="0" step="any" placeholder="Share" value={p.share} onChange={(e) => setPeople(people.map((x) => x.id === p.id ? { ...x, share: e.target.value } : x))} />
            <button className="btn btn-ghost btn-sm" disabled={people.length <= 2} onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>Remove</button>
          </div>
        ))}
        <button className="btn btn-ghost btn-sm" onClick={() => setPeople([...people, { id: uid(), name: "", share: "" }])}>+ Add person</button>

        <div className={balanced ? "sum-ok" : "sum-warn"}>
          Shares: {sharesSum.toLocaleString()} / {totalNum.toLocaleString()} {currency}{balanced ? " — balanced" : ""}
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy} onClick={submit}>
          {busy ? "Generating Pay Address…" : "Create split & payment links"}
        </button>
      </div>
    </main>
  );
}

/* ---------- organizer detail ---------- */
function SplitDetail({ split, update, onDelete }: {
  split?: Split;
  update: (fn: (s: Split) => Split) => void;
  onDelete: () => void;
}) {
  const [qrFor, setQrFor] = useState<string | null>(null);
  if (!split) {
    return (
      <main className="narrow">
        <button className="btn btn-ghost btn-sm" onClick={() => go("/")}>← Back</button>
        <p className="muted">This split does not exist in this browser.</p>
      </main>
    );
  }
  const allPaid = split.participants.every((p) => p.status === "paid");
  const pending = split.participants.filter((p) => p.status === "pending");

  return (
    <main className="narrow">
      <button className="btn btn-ghost btn-sm" onClick={() => go("/")}>← All splits</button>
      <div className="split-card-head">
        <h1 className="page-title">{split.title}</h1>
        <span className={`badge badge-${split.status}`}>{split.status}</span>
      </div>
      {split.note && <p className="muted">{split.note}</p>}
      <div className="card">
        <Progress split={split} />
        <div className="pay-address">
          <span className="muted">Organizer Pay Address</span>
          <code title={split.payAddress}>{split.payAddress ? trunc(split.payAddress, 36) : "generating…"}</code>
          <span className={`badge ${split.payAddressIsReal ? "badge-real" : "badge-demo"}`}>
            {split.payAddressIsReal ? "real SDK keyring" : "demo identity"}
          </span>
          {split.payAddress && <CopyButton text={split.payAddress} label="Copy" />}
        </div>
      </div>

      <h2 className="section-title">Participants</h2>
      <div className="card">
        {split.participants.map((p) => (
          <div key={p.id} className="participant">
            <div className="participant-main">
              <span className={`dot ${p.status}`} />
              <div>
                <strong>{p.name}</strong>
                <div className="muted small">
                  {fmt(p.share, split.currency)}
                  {p.status === "paid" && p.paidAt ? ` · paid ${new Date(p.paidAt).toLocaleString()}` : " · awaiting payment"}
                </div>
              </div>
              <span className={`badge badge-${p.status}`}>{p.status}</span>
            </div>
            {p.status === "pending" && split.status === "open" && (
              <div className="participant-actions">
                <CopyButton text={payLink(split, p)} />
                <button className="btn btn-ghost btn-sm" onClick={() => setQrFor(qrFor === p.id ? null : p.id)}>
                  {qrFor === p.id ? "Hide QR" : "Show QR"}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => go(payLink(split, p).split("#")[1])}>
                  Open pay screen
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => update((s) => ({ ...s, participants: s.participants.map((x) => x.id === p.id ? { ...x, status: "paid", paidAt: new Date().toISOString(), receiptId: "marked-manually-by-organizer" } : x) }))}
                >
                  Mark paid
                </button>
              </div>
            )}
            {qrFor === p.id && p.status === "pending" && (
              <div className="qr-box"><Qr text={payLink(split, p)} /><div className="muted small">{p.name} scans to pay {fmt(p.share, split.currency)} privately</div></div>
            )}
          </div>
        ))}
      </div>

      <div className="privacy-grid">
        <div className="card">
          <h3>What the chain sees</h3>
          <ul className="checklist">
            <li>A valid shielded transfer proof</li>
            <li>No sender, no receiver, no amount</li>
            <li>No link between participants</li>
          </ul>
        </div>
        <div className="card">
          <h3>What you see</h3>
          <ul className="checklist">
            <li>Paid / pending per participant</li>
            <li>Total collected vs. target</li>
            <li>Nothing about their wallets or balances</li>
          </ul>
        </div>
      </div>

      <DemoBanner />

      <div className="actions-row">
        {split.status === "open" && (
          <button
            className="btn btn-primary"
            disabled={!allPaid}
            title={allPaid ? "" : `${pending.length} participant(s) still pending`}
            onClick={() => update((s) => ({ ...s, status: "settled" }))}
          >
            {allPaid ? "Settle & close split" : `Settle (${pending.length} pending)`}
          </button>
        )}
        {split.status !== "open" && (
          <button className="btn btn-ghost" onClick={() => update((s) => ({ ...s, status: "open" }))}>Reopen</button>
        )}
        <button className="btn btn-danger-ghost" onClick={() => { if (confirm("Delete this split?")) onDelete(); }}>Delete</button>
      </div>
      {split.status === "settled" && (
        <p className="muted">Settled. In production the organizer now withdraws the shielded balance to an EVM wallet (burn) — the withdrawal reveals only the total, never who paid what.</p>
      )}
    </main>
  );
}

/* ---------- participant pay screen ---------- */
function PayScreen({ payload, localSplit, onPaid }: {
  payload: PayLinkPayload | null;
  localSplit?: Split;
  onPaid: (receiptId: string, paidAt: string) => void;
}) {
  const [step, setStep] = useState<PayStep | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [validAddress, setValidAddress] = useState<boolean | null>(null);

  const localParticipant = useMemo(
    () => localSplit?.participants.find((p) => p.id === payload?.participantId),
    [localSplit, payload],
  );
  const alreadyPaid = localParticipant?.status === "paid";

  useEffect(() => {
    if (payload?.payAddress) anomaPay.validatePayAddress(payload.payAddress).then(setValidAddress);
  }, [payload]);

  if (!payload) {
    return (
      <main className="narrow">
        <h1 className="page-title">Invalid payment link</h1>
        <p className="muted">This link is malformed or incomplete. Ask the organizer to resend it.</p>
        <button className="btn btn-primary" onClick={() => go("/")}>Go to Private Split</button>
      </main>
    );
  }

  const pay = async () => {
    const result = await anomaPay.payShare(
      {
        payAddress: payload.payAddress,
        amount: payload.share,
        currency: payload.currency,
        memo: `${payload.title} — ${payload.participantName}'s share`,
      },
      setStep,
    );
    setReceipt(result.receiptId);
    onPaid(result.receiptId, result.settledAt);
  };

  const stepLabel: Record<PayStep, string> = {
    shield: "Shielding your funds…",
    transfer: "Sending shielded transfer…",
    confirm: "Confirming…",
  };

  return (
    <main className="narrow">
      <div className="card pay-card">
        <span className="badge badge-demo">demo payment — no funds move</span>
        <h1 className="page-title">{payload.title}</h1>
        <p className="muted">{payload.organizer} invited you to split this bill.</p>
        {payload.note && <p>{payload.note}</p>}
        <div className="pay-amount">
          <span className="muted">{payload.participantName}, your share</span>
          <strong>{fmt(payload.share, payload.currency)}</strong>
        </div>
        <div className="pay-address">
          <span className="muted">To organizer Pay Address</span>
          <code title={payload.payAddress}>{trunc(payload.payAddress, 36)}</code>
          {validAddress === true && <span className="badge badge-real">valid AnomaPay address</span>}
          {validAddress === false && <span className="badge badge-demo">demo address</span>}
        </div>

        <ul className="checklist">
          <li>Your wallet address is never shown to the organizer</li>
          <li>The amount and your identity stay hidden on-chain</li>
          <li>You keep a receipt you can disclose if ever needed</li>
        </ul>

        {alreadyPaid && !receipt && (
          <div className="sum-ok">This share is already marked paid. Nothing else to do.</div>
        )}
        {receipt ? (
          <div className="receipt">
            <strong>Paid — thank you.</strong>
            <div className="muted small">Demo receipt (commitment hash, not a tx hash):</div>
            <code className="receipt-id">{receipt}</code>
            <CopyButton text={receipt} label="Copy receipt" />
          </div>
        ) : (
          !alreadyPaid && (
            <button className="btn btn-primary btn-block" disabled={step !== null} onClick={pay}>
              {step ? stepLabel[step] : `Pay ${fmt(payload.share, payload.currency)} privately`}
            </button>
          )
        )}
        {step && !receipt && (
          <div className="pay-steps">
            {(["shield", "transfer", "confirm"] as PayStep[]).map((s) => (
              <span key={s} className={s === step ? "pay-step active" : "pay-step"}>{s}</span>
            ))}
          </div>
        )}
      </div>
      <button className="btn btn-ghost btn-sm" onClick={() => go("/")}>← Private Split home</button>
    </main>
  );
}
