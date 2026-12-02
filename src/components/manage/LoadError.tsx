import { ErrorState } from "./Shell";
import s from "./manage.module.css";

export function LoadError({ reason }: { reason: "config" | "unavailable" }) {
  return (
    <main className={s.page}>
      <ErrorState
        title={reason === "config" ? "The dashboard is not configured" : "Feedback data is unavailable right now"}
        body={
          reason === "config"
            ? "The Apps Script connection is missing or invalid. Check APPS_SCRIPT_URL and APPS_SCRIPT_SHARED_SECRET (docs/DEPLOYMENT.md §2). No figures are shown rather than incomplete ones."
            : "The Google Sheets backend did not respond. Please try again in a minute. No figures are shown rather than incomplete ones."
        }
      />
    </main>
  );
}
