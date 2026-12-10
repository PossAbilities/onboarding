/**
 * Runs once when the server starts. Starts the daily housekeeping timer
 * (expired saved logins, and people past their data-retention date). Emails
 * are not sent from here; reminders stay on /api/cron/reminders.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { runHousekeeping } = await import("./lib/retention");
  const tick = async () => {
    try {
      const r = await runHousekeeping();
      console.info(
        `[housekeeping] removed ${r.purgedCredentials} expired login(s), deleted ${r.retention.deleted} person(s) past their retention date` +
          (r.retention.errors.length ? `; errors: ${r.retention.errors.join("; ")}` : ""),
      );
    } catch (e) {
      console.error("[housekeeping] failed:", e instanceof Error ? e.message : e);
    }
  };
  // A minute after start (so the server is up), then every 24 hours.
  setTimeout(tick, 60_000).unref();
  setInterval(tick, 24 * 60 * 60 * 1000).unref();
}
