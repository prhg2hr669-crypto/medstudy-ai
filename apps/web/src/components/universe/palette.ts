/**
 * How learning states look in the Knowledge Universe.
 *
 * The rest of the app shows the seven states as categorical hues next to
 * their names (chips, bars, lists). In a 3D field every star sits next to
 * every other, so all pairs must stay distinguishable, and seven hues cannot
 * do that (validate_palette.js, all pairs, on #080d16: ΔE 4.3 under
 * deuteranopia, 12.1 even with full colour vision). The universe therefore
 * encodes what the states mean:
 *
 * - progress is ordinal → one cool hue from dim to bright (not studied →
 *   consolidated), monotone in lightness with steps ≥ 0.06 OKLCH L, and the
 *   halo grows with it;
 * - weak and needs-review need attention → a red and an amber outside that
 *   hue, which also pulse.
 *
 * Validated on #080d16: every pair ≥ 8.4 ΔE under protanopia/deuteranopia
 * except adjacent ramp steps (ordinal, ΔL ≥ 0.07); attention colours pass
 * the categorical checks against the ramp. "Not studied" sits under 3:1 on
 * purpose (an unlit star): it is hollow, labelled on hover and listed in the
 * table view at /argomenti.
 */

export interface StateStyle {
  color: string;
  /** Halo size relative to the star; 0 = no halo. */
  glow: number;
  pulse: boolean;
  hollow: boolean;
}

export const STATE_STYLE: Record<string, StateStyle> = {
  not_studied: { color: '#4e5c6b', glow: 0, pulse: false, hollow: true },
  introduced: { color: '#4877a6', glow: 0.6, pulse: false, hollow: false },
  practised: { color: '#5594cf', glow: 0.8, pulse: false, hollow: false },
  developing: { color: '#71bae9', glow: 1, pulse: false, hollow: false },
  consolidated: { color: '#b3e8fb', glow: 1.25, pulse: false, hollow: false },
  weak: { color: '#e24942', glow: 1, pulse: true, hollow: false },
  needs_review: { color: '#cd9219', glow: 1, pulse: true, hollow: false },
};

/** Legend order: the progress ramp from dim to bright, then what needs attention. */
export const PROGRESS_STATES = ['not_studied', 'introduced', 'practised', 'developing', 'consolidated'] as const;
export const ATTENTION_STATES = ['weak', 'needs_review'] as const;
