# UI/UX Design Specification — SnapSave Bot

## 1. Design Philosophy
Inspired by **Windows 11 Fluent Design** and modern AI desktop assistants:
- Translucent, layered dark slate surfaces by default (`#0b0f17` canvas, `#0f172a` elevated cards, subtle `white/10` hairlines) with a clean light theme (`#f8fafc` / `#ffffff`).
- Friendly, conversational personality rather than a sterile Windows toast notification.
- Minimal friction: 1-click save with `Enter`, dismiss with `Esc`, or fast inline subfolder creation without leaving the popup.

## 2. Visual Tokens

| Token | Dark Theme | Light Theme | Usage |
| :--- | :--- | :--- | :--- |
| App Canvas | `#0b0f17` | `#f8fafc` (Slate 50) | Dashboard background |
| Elevated Card | `#0f172a` / `white/[0.03]` | `#ffffff` | Floating popup & dashboard cards |
| Primary Accent | `#06b6d4` → `#2563eb` | `#06b6d4` → `#2563eb` | Primary Save CTA, bot visor, active pills |
| Success Accent | `#10b981` (Emerald 500) | `#10b981` | Saved confirmation, active monitoring badge |
| Warning Accent | `#f59e0b` (Amber 500) | `#f59e0b` | Paused state, missing monitored folder |
| Typography | `"Segoe UI Variable", "Segoe UI", Inter, sans-serif` | Same | Native Windows 11 legibility |

## 3. Bot Avatar (`BotAvatar.tsx`)
Custom vector squircle assistant with four expressive states:
- `idle`: Cyan glowing visor eyes.
- `alert`: Gentle vertical bob (`animate-bot-bob`) with pulsing emerald status dot.
- `saved`: Emerald gradient body with happy curved eyes.
- `paused`: Muted slate gradient with amber narrowed visor eyes.

## 4. Floating Assistant Layout (`416 × 532 px`)
1. **Draggable Header (`drag-region`)**: `BotAvatar`, `"SnapSave Bot"`, source app hint (`Snipping Tool / Windows`, `Clipboard`, `ShareX`, etc.), queue badge (`+N queued`), and Close (`X`) button (`no-drag`).
2. **Greeting Bubble**: `"Hey! Where would you like to save this screenshot?"`
3. **Preview Stage (`148px` height)**: Aspect-preserved image preview, bottom overlay pill showing `width × height · byteSize`, and quick **Copy** button.
4. **Naming & Format Row**: Editable filename input + compact format dropdown (`Orig`, `PNG`, `JPG`, `WebP`).
5. **Save Destination**: Active path display + **Browse** button + inline **New Folder** toggle + horizontal quick-select chips (**Default** + **Recent Folders**).
6. **Footer Actions**: **Dashboard** quick link, **Cancel**, and **Save** primary gradient button.
7. **Post-Save State**: Brief celebratory confirmation with **Open Image** and **Open Folder** buttons before auto-hiding or advancing the queue after `1.3s`.

## 5. Audio Feedback (`src/utils/sound.ts`)
Uses Web Audio API synthesized chimes (`playDetectChime`: D5 → A5 sine; `playSuccessChime`: E5 → B5 triangle) when *Notification Sound* is enabled—requiring zero external audio files.
