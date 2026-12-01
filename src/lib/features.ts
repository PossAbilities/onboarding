/**
 * Feature switches.
 *
 * JOURNEY_ENABLED — the gamified induction journey (missions, XP, badges,
 * leaderboard, knowledge hub, videos…). Switched OFF for now so candidates get
 * a simple onboarding dashboard. Nothing is deleted: set
 * NEXT_PUBLIC_ENABLE_JOURNEY=true at build time to bring it all back.
 */
export const JOURNEY_ENABLED = process.env.NEXT_PUBLIC_ENABLE_JOURNEY === "true";

/** Pages that belong to the gamified journey (hidden while it's off). */
export const JOURNEY_PATHS = [
  "/journey",
  "/milestones",
  "/leaderboard",
  "/badges",
  "/modules",
  "/knowledge-hub",
  "/my-logins",
  "/documents",
  "/benefits",
  "/videos",
  "/testimonials",
  "/welcome",
];
