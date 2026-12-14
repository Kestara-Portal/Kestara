# Kestara — Color Palette

> **Status:** Implemented in `app/globals.css`  
> **Confirmed direction:** Magenta  
> **Confirmed primary color:** `#A21CAF`

## 1. Confirmed Brand Direction

Kestara uses a Magenta visual direction, confirmed by the Project Owner. The primary color and its supporting tokens are implemented as Tailwind theme tokens in `app/globals.css`:

| Token | Value | Status |
|---|---|---|
| `--color-brand` | `#A21CAF` | Confirmed primary; implemented |
| `--color-brand-hover` | `#86198F` | Implemented; hover/pressed state |
| `--color-brand-dark` | `#701A75` | Implemented; dark emphasis / text on soft fills |
| `--color-brand-soft` | `#FAE8FF` | Implemented; soft backgrounds and badges |
| `--color-brand-soft-strong` | `#F5D0FE` | Implemented; gradient partner for soft fills |
| `--color-foreground` | `#0F172A` | Implemented; body and form text |
| `--color-muted` | `#5F5868` | Implemented; secondary text, hints, placeholders |
| `--color-line` | `#E9E4EB` | Implemented; borders/dividers |
| `--color-control-border` | `#8A8290` | Implemented; form control borders |
| `--color-danger` | `#DC2626` | Implemented; destructive/error state |
| `--color-success` | `#16794A` | Implemented; success state (semantic green, not brand) |

Measured contrast against white: primary `#A21CAF` 6.3:1, hover `#86198F` 8.2:1, dark `#701A75` 10.0:1, muted `#5F5868` 6.8:1, foreground `#0F172A` 17.9:1.

The UI is light-only: `app/globals.css` pins `color-scheme: light` and does not swap tokens on `prefers-color-scheme`. Do not add a dark palette unless a full dark stylesheet is approved and every surface is migrated with it.

## 2. Usage Rules

- Use the brand magenta for main actions, active navigation, and selected states.
- Do not use magenta for every element; preserve hierarchy and whitespace.
- Use semantic status colors consistently and pair them with text/icons.
- Do not communicate status through color alone.
- Keep body text contrast readable.
- Avoid gradients unless approved in the final design system.

## 3. Accessibility Gate

Before declaring the palette final:
- Check text/background contrast against WCAG 2.2 AA targets.
- Check focus indicators and disabled states.
- Test the palette in light and dark contexts if dark mode is required.
- Check color-blind distinguishability for status indicators.

All tokens above are recorded as established project choices and are implemented in `app/globals.css`. Re-run the contrast figures if any value changes.
