# VivaWorkbench styling standard

## Fixed user-approved workspace layout

Dashboard (“Your day, at a glance.”), Roster and Participants must use
`pinned-workspace-page`: full available content width, no centred container,
24px horizontal padding on desktop and 12px on mobile. Headings, summary
cards and tables share the same left edge, 24px from the sidebar on desktop.
Apply this to loading and error states too. The user explicitly requires
this layout to remain unchanged; do not alter it without a new explicit request.

VivaWorkbench uses Tailwind CSS v4 for all ordinary interface styling.

Use Tailwind utilities for:

- layout, width, height, spacing and responsive behaviour;
- typography, font size, weight and line height;
- colours, borders, radii and shadows;
- hover, focus, disabled and selected states;
- standard transitions and transforms.

Shared design tokens live in `src/tailwind.css`. Reuse the `brand`, `ink`,
`muted`, `line`, `canvas`, `positive`, `warning` and `danger` tokens instead of
introducing new hard-coded values.

Plain CSS is allowed only when a Tailwind utility would make the behaviour
materially harder to understand. Current approved exceptions are:

- the 24-hour roster time canvas and absolutely positioned shift geometry;
- drag-and-drop landing indicators and collision previews;
- keyframe animations;
- browser-specific scrollbar treatment.

New screens must not add feature stylesheets. Add utilities directly to the
React component or create a reusable Tailwind `@utility` in `src/tailwind.css`.

## Shared page patterns

- Public pages use `PublicShell`, `marketingWidth`, `marketingHeading` and
  `marketingAction`. The homepage explains the audience, jobs and product before
  secondary messages. Use actual product previews with visible demo provenance.
- Active workspace pages use `PageHeader` for the category, title, description
  and primary action. Do not recreate page-heading styles per feature.
- Summary surfaces use `summary-grid`, `summary-card`, `SummaryStat` and
  `FinanceKpi`. Keep non-status metrics neutral.
- Forms use `workspace-field`; actions use `primary-button` and
  `secondary-button`; scrollable sections can use `workspace-tabs`.
- Use DM Sans throughout. Default root size is 16px; the saved display settings
  adjust it to 14, 16, 18 or 20px. Avoid labels below 11px in workspace modules.
- Keep panels white with neutral 1px borders and 12–22px radii. Colour is one
  green family: `brand-*` (teal) for primary actions, selection, links and focus
  rings; `pine-*` (deep evergreen) for hero surfaces; `accent-*` (mint) for
  small highlights such as headline words and live dots. Charcoal (`ink`) is for
  text and structure. Do not introduce orange. Status colours are green (good),
  gold (warning) and rose (critical), always with a label or icon.
- Primary button text is white on `brand-600` or darker; do not lighten it.
- Charts use the validated pair teal `#0b8672` (first series) and violet
  `#7c5cc4` (second series), with a legend, direct labels and a table fallback.
- Light cards placed inside a white-text area need the `on-light` class (a
  legacy rule otherwise forces their text to white); avoid the literal class
  `text-white` in hover variants there and use `text-[#fff]`.
- On mobile, large tables and tab lists scroll inside their own containers;
  the document itself must not overflow horizontally.

The legacy stylesheet still contains specialised feature layout rules. Reuse
shared primitives for new work and remove superseded per-page rules as pages
are migrated; do not introduce another independent visual theme.

## Motion

Motion lives in the "Brand & motion layer" at the end of `src/tailwind.css` and
is switched off entirely under `prefers-reduced-motion`.

- Pages rise in on navigation (plus a view-transition cross-fade where the
  browser supports it); `summary-grid` / `stagger` children and table rows
  enter in sequence. Add `stagger` to a grid to opt in.
- `CountUp` animates headline numbers; `bar-grow` animates progress bars from
  the left; `live-dot` pulses a status dot.
- Overlays: `modal-card` pops in, `aside[role="dialog"]` drawers slide from the
  right, `action-toast` rises.
- Loading uses the shimmer placeholders in `src/components/Skeleton.tsx`
  (`PageSkeleton`, `TableSkeleton`, `BoardSkeleton`, `RosterSkeleton`), never
  bare "Loading…" text.

## Tables

Every record list paginates with `usePagination` + `<Pagination />` from
`src/components/Pagination.tsx` (10 rows by default; 25 / 50 selectable). The
footer hides itself when there are 10 or fewer rows.
