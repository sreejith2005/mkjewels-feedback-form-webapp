"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "./manage.module.css";

const STATUSES = ["Pending", "In progress", "Resolved"] as const;

/** Records a manager's progress on a callback. Does not contact the customer. */
export function CallbackControl({ refId, status, canEdit }: { refId: string; status: string; canEdit: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  if (!canEdit) return <span className={s.status} data-status={status}>{status}</span>;
  return (
    <span className={s.cbControl}>
      <label className="visually-hidden" htmlFor={`cb-${refId}`}>
        Callback status for {refId}
      </label>
      <select
        id={`cb-${refId}`}
        value={value}
        disabled={state === "saving"}
        data-status={value}
        onChange={async (e) => {
          const next = e.target.value;
          const prev = value;
          setValue(next);
          setState("saving");
          const res = await fetch("/api/manage/callback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ref: refId, status: next }),
          }).catch(() => null);
          if (res?.ok) {
            setState("idle");
            router.refresh();
          } else {
            setValue(prev);
            setState("error");
          }
        }}
      >
        {STATUSES.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      {state === "saving" && <span className={s.muted}>Saving…</span>}
      {state === "error" && (
        <span className={s.errorText} role="alert">
          Not saved — try again
        </span>
      )}
    </span>
  );
}
