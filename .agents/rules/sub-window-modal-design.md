---
trigger: always_on
description: Standard design system and Add/Edit reuse rule for all modal sub-windows in CREST web app
---

Whenever the user asks to create or convert any form, flow, or feature into a **sub-window** (modal dialog), always follow both the standard CREST forest-green gradient modal design and the Add/Edit reuse rule:

1. **DialogContent shell**:
   - `p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]` (use `overflow-visible` with `rounded-t-2xl` on the header and `rounded-b-2xl` on the body if the modal contains non-portaled combobox popovers).
   - Choose an appropriate width (`sm:max-w-lg`, `max-w-2xl`, `max-w-4xl`, or `sm:max-w-4xl`) and keep fields compact with proportional 12-column grids so scrolling is minimized.
2. **Forest-Green Gradient Header** (`shrink-0`):
   - Container: `bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3`
   - Left side: `h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white` icon box + `<DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">` with bold white `<DialogTitle className="text-base font-bold text-white leading-tight">` and soft emerald `<DialogDescription className="text-xs text-emerald-100/90 leading-tight">`.
   - Right side: Dedicated circular close button `<button type="button" onClick={...} className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"><X className="h-4 w-4" /></button>` (default Radix close icon is hidden via `[&>button]:hidden`).
3. **Scrollable White Body**:
   - `flex-1 overflow-y-auto px-5 py-4 bg-white`
   - Use soft emerald-tinted rounded-xl inputs (`rounded-xl bg-[#f8fbf9] border-emerald-200/80`), uppercase muted section headings (`text-[11px] font-bold uppercase tracking-wider text-gray-500`), and deep forest-green (`bg-[#1d442d] text-white`) active pill selectors where applicable.
4. **Sticky Bottom Footer**:
   - `flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white`
   - Outline `Cancel` button (`rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs`) + primary action button (`rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm`).
5. **Same Sub-Window for Edit (Mandatory Parity)**:
   - Whenever a module uses a sub-window to add/create records and also has an **Edit** (or read-only **View**) action for those records, **Edit MUST open in that same sub-window** — never navigate away to a separate edit page.
   - Pass the existing item (e.g. `editingItem` / `groupWorkLog`) and optional `readOnly` prop into the same dialog, pre-populate all fields, exclude the current record from duplicate checks, switch the header title to `Edit ...` and primary button to `Save Changes` / `Update ...`, and reset edit state when the dialog closes or when clicking `Add`.
