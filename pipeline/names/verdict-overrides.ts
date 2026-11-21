import type { Verdict } from './verdicts.ts'

/**
 * Replaces each overridden Verdict with the override, keeping the names it
 * was reviewed with. A review or an audit may replace a Verdict, so the
 * overrides apply whenever the Verdicts are read. Throws for an override of
 * a Candidate without a Verdict
 */
export const applyVerdictOverrides = (
  verdicts: Map<number, Verdict>,
  overrides: VerdictOverride[],
): Map<number, Verdict> => {
  for (const override of overrides) {
    const verdict = verdicts.get(override.ott)
    if (!verdict) {
      throw new Error(
        `The override of OTT ${override.ott} has no Verdict to replace`,
      )
    }
    const base = {
      ott: verdict.ott,
      taxonName: verdict.taxonName,
      names: verdict.names,
      reason: `Override: ${override.reason}`,
    }
    verdicts.set(
      override.ott,
      override.accept
        ? {
            ...base,
            accept: true,
            displayName: override.displayName,
            aliases: override.aliases,
            answer: override.answer,
            audited: true,
          }
        : { ...base, accept: false },
    )
  }
  return verdicts
}

/**
 * A Verdict decided by hand, which no review or audit replaces, such as a
 * Display name kept apart from a namesake's or a name the review missed
 */
export type VerdictOverride = { ott: number; reason: string } & (
  | { accept: true; displayName: string; aliases: string[]; answer: boolean }
  | { accept: false }
)
