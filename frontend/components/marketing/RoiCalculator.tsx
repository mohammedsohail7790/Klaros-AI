"use client";

import { useState } from "react";

const PLANS = { essential: { label: "Essential", price: 39 }, professional: { label: "Professional", price: 149 } } as const;
type PlanKey = keyof typeof PLANS;

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const FIELD = "mt-1 w-full rounded-xl border border-border-strong bg-surface px-4 py-3 text-[16px] text-foreground";

/** Estimate of revenue recovered by answering missed calls, against the plan cost. Pure arithmetic, nothing leaves the page. */
export default function RoiCalculator() {
  const [missed, setMissed] = useState("20");
  const [value, setValue] = useState("300");
  const [rate, setRate] = useState("50");
  const [plan, setPlan] = useState<PlanKey>("essential");

  const monthly = num(missed) * (Math.min(num(rate), 100) / 100) * num(value);
  const annual = monthly * 12;
  const cost = PLANS[plan].price * 12;
  const net = annual - cost;
  const multiple = cost > 0 ? net / cost + 1 : 0;

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form className="space-y-5 rounded-3xl bg-surface p-6 shadow-card sm:p-8" onSubmit={(e) => e.preventDefault()}>
        <h2 className="font-display text-2xl font-semibold tracking-tight">Your business</h2>
        <label className="block text-[15px] font-medium">
          Monthly calls you currently miss
          <input className={FIELD} inputMode="numeric" value={missed} onChange={(e) => setMissed(e.target.value)} />
        </label>
        <label className="block text-[15px] font-medium">
          Average job or sale value ($)
          <input className={FIELD} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <label className="block text-[15px] font-medium">
          % of answered calls that convert
          <input className={FIELD} inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} />
        </label>
        <label className="block text-[15px] font-medium">
          Plan
          <select className={FIELD} value={plan} onChange={(e) => setPlan(e.target.value as PlanKey)}>
            {(Object.keys(PLANS) as PlanKey[]).map((k) => (
              <option key={k} value={k}>
                {PLANS[k].label} ({usd(PLANS[k].price)}/mo)
              </option>
            ))}
          </select>
        </label>
      </form>
      <div className="flex flex-col justify-center gap-6 rounded-3xl bg-surface p-6 shadow-card sm:p-8" aria-live="polite">
        <Result label="Monthly revenue recovered" value={usd(monthly)} />
        <Result label="Annual revenue recovered" value={usd(annual)} />
        <Result label="Annual Klaros AI cost" value={usd(cost)} />
        <Result label={net > 0 ? `Net annual return (${multiple.toFixed(0)}x your investment)` : "Net annual return"} value={usd(net)} strong />
        <p className="text-sm text-muted-foreground">An estimate from the numbers you enter, not a guarantee.</p>
      </div>
    </div>
  );
}

function Result({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className={`font-display font-semibold tracking-tight ${strong ? "text-5xl text-accent" : "text-3xl"}`}>{value}</p>
      <p className="text-[15px] text-muted">{label}</p>
    </div>
  );
}
