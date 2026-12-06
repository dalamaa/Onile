# Onile vintage arcade design system

Updated for the user's 2026-12-06 design brief. This replaces the earlier dark, neon, 3D design guidance.

## Direction

Onile is a social arcade, not a fintech dashboard or house-versus-player casino. The visual reference is vintage cartoon packaging: inked outlines, warm paper, tactile yellow buttons, expressive 2D characters, and compact mobile layouts. The hero's single memorable moment is the illustrated scenario carousel; other sections stay restrained.

## Tokens

| Role | Value | Use |
| --- | --- | --- |
| Warm cream | `#FFF0D0` | page background |
| Light cream | `#FFF8E8` | cards and readable surfaces |
| Dark cocoa | `#382218` | primary text, outlines, tactile shadows |
| Secondary brown | `#694B39` | secondary text |
| Arcade yellow | `#F4C542` | primary actions, hero, mascot backdrop |
| Cherry red | `#C9362B` | selection and emphasis |
| Deep red | `#8D211C` | accessible links and important copy |
| Golden amber | `#D99432` | supporting artwork |

Headings: Fredoka 600–700 with Trebuchet MS fallback. Body: Nunito 700–800 where appropriate with Trebuchet MS fallback. Avoid tiny uppercase metadata in ordinary play. Use straightforward sentence-case labels.

Buttons and cards have 2–4px cocoa outlines, 9–18px rounded corners and 3–8px hard cocoa offset shadows. Do not use glossy gradients or soft fintech glow. Maintain at least 44px touch targets, visible focus, 16px-ish body copy, and reduced-motion alternatives.

## Layout

Desktop: compact left headline/CTA paired with a large illustrated right carousel. Four game covers in a two-column grid. Meet Onile presents mascot plus benefit copy. Mobile: headline and CTA before the illustrated slide, then single-column covers and compact controls. Keep match actions immediately visible.

Approved sizing refinement: at 100% browser zoom, desktop uses a centred 960px maximum content width (roughly the previous 1180px container viewed at 80% zoom), 720px form width and 700px gameplay/results width. Desktop type, art, cards and section gaps are proportionally reduced with CSS tokens under a 1024px breakpoint; tablet uses a gentler compact layout; mobile keeps readable type and comfortable controls. Do not use global CSS zoom or transform scaling.

The code lives in `src/index.css`; original vector artwork lives in `src/ArcadeArt.tsx` and is rendered as local SVG components. The SVG values are illustrative only, never official round values.

## Motion and trust

Carousel advances every 5.5 seconds, offers pause/navigation and swipe, stops on focus/hover, and does not auto-rotate with reduced motion. Results animate only after on-chain confirmation. Never substitute illustrations or preview outcomes for authoritative chain data. Demo credits have no monetary value; real OKB is required for mainnet gas.
