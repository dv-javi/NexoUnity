// Nexo Harness — centralized motion presets
// All durations in ms. All easings match the Nexo Obsidian design language.

export const ease = {
  spring:   [0.16, 1, 0.3, 1]  as [number,number,number,number],
  smooth:   [0.4, 0, 0.2, 1]   as [number,number,number,number],
  out:      [0.0, 0.0, 0.2, 1] as [number,number,number,number],
  outExpo:  [0.19, 1, 0.22, 1] as [number,number,number,number],
  inOut:    [0.4, 0, 0.6, 1]   as [number,number,number,number],
} as const;

// Spring physics config (Motion `spring` type)
export const spring = {
  gentle: { type: "spring" as const, stiffness: 200, damping: 30 },
  snappy: { type: "spring" as const, stiffness: 400, damping: 35 },
  bouncy: { type: "spring" as const, stiffness: 300, damping: 20 },
  slow:   { type: "spring" as const, stiffness: 100, damping: 25 },
} as const;

// Tween durations (ms)
export const dur = {
  micro:     0.10,  // 100ms — hover, button press
  fast:      0.15,  // 150ms — icon swap, badge
  component: 0.20,  // 200ms — card, tooltip
  layout:    0.28,  // 280ms — sidebar, panel
  page:      0.35,  // 350ms — page transition
  ambient:   0.60,  // 600ms — ambient entrance
} as const;

// Reusable transition objects
export const transition = {
  micro:     { duration: dur.micro,     ease: ease.smooth },
  fast:      { duration: dur.fast,      ease: ease.smooth },
  component: { duration: dur.component, ease: ease.spring },
  layout:    { duration: dur.layout,    ease: ease.spring },
  page:      { duration: dur.page,      ease: ease.outExpo },
  ambient:   { duration: dur.ambient,   ease: ease.outExpo },
} as const;

// Standard page entrance variants
export const pageVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: dur.page, ease: ease.outExpo } },
  exit:    { opacity: 0, transition: { duration: dur.fast, ease: ease.smooth } },
};

// Stagger list entrance
export function staggerChildren(delayChildren = 0.05, staggerChildren_ = 0.04) {
  return {
    animate: { transition: { delayChildren, staggerChildren: staggerChildren_ } },
  };
}

// Item that slides up
export const itemVariants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: dur.component, ease: ease.spring } },
};

// Fade only
export const fadeVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: dur.component } },
  exit:    { opacity: 0, transition: { duration: dur.fast } },
};

// Sidebar collapse
export const sidebarVariants = {
  expanded: { width: 220 },
  collapsed: { width: 52 },
};
