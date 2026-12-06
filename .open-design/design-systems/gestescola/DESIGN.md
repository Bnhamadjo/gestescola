# gestEscola

> The design system of the app at `.` (React, React Native, Expo, NativeWind), taken from its own tokens and components. Designs built on it should look like they belong in the app.

## Rules

- Use only the tokens in tokens.css, by variable name. Never paste a raw value that a token already has.
- Build every part from a component listed below and mark it `data-od-component="<Name>"`; mark a part with no match `data-od-component="new:<Name>"`.
- Themes: light and dark. Dark values apply under `[data-theme="dark"]` and `.dark`.

## Colour

- `--colors-gestescola-50`: #eef7ff (tailwind.config.js:9)
- `--colors-gestescola-500`: #2563eb (tailwind.config.js:10)
- `--colors-gestescola-700`: #1d4ed8 (tailwind.config.js:11)
- `--color-background`: #f8fafc
- `--color-surface`: #ffffff
- `--color-text`: #0f172a
- `--color-muted`: #64748b
- `--color-border`: #e2e8f0
- `--color-accent`: #2563eb
- `--color-success`: #166534
- `--color-warning`: #92400e
- `--color-danger`: #b91c1c
- `--color-nav-active`: #eef7ff

### Dark theme

- `--color-background`: #0b1220
- `--color-surface`: #111b2e
- `--color-text`: #f1f5f9
- `--color-muted`: #a7b3c5
- `--color-border`: #26364f
- `--color-accent`: #60a5fa
- `--color-success`: #4ade80
- `--color-warning`: #fbbf24
- `--color-danger`: #f87171
- `--color-nav-active`: #182b47

## Typography

- `--font-body`: Inter, system-ui, sans-serif
- `--text-xs`: 12px
- `--text-sm`: 14px
- `--text-base`: 16px
- `--text-lg`: 20px
- `--text-xl`: 28px

## Radius, spacing and shadow

- `--space-1`: 4px; `--space-2`: 8px; `--space-3`: 12px; `--space-4`: 16px; `--space-6`: 24px; `--space-8`: 32px
- `--radius-sm`: 8px; `--radius-md`: 12px; `--radius-lg`: 16px; `--radius-full`: 999px
- `--shadow-card`: 0 1px 3px rgb(15 23 42 / 8%)

## Components

- **Can** (`src/components/ui/Can.tsx`): props: role, currentRole, children, fallback
- **InlineMessage** (`src/components/ui/FormControls.tsx`)
- **PrimaryButton** (`src/components/ui/FormControls.tsx`): props: label, onPress, loading, disabled
- **TextField** (`src/components/ui/FormControls.tsx`): props: label, value, onChangeText, placeholder, keyboardType, multiline
- **DashboardNavigation** (`src/components/ui/DashboardNavigation.tsx`): props: title, subtitle, actions
- **AnnouncementsManager** (`src/components/forms/AnnouncementsManager.tsx`)
- **ChoiceChips** (`src/components/ui/FormControls.tsx`): props: label, value, options, onChange
