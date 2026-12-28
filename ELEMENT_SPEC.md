# ELEMENT_SPEC.md — Single-Element Craft Specification

> Fill this checklist out first whenever starting a new Studio from `studio-kit`.

## 1. Target UI Element
- **Element Name:** *(e.g. Bottom Sheet / Drawer / Navigation Bar / Action Button)*
- **Core Job:** *(One sentence describing what makes this element feel effortless vs. frustrating)*

## 2. Ergonomic & Motion Invariants
- [ ] **Interruptible Physics:** Driven by Blood WASM (`studio_spring_step`); interrupting mid-flight preserves velocity with zero jumps.
- [ ] **Never Scale from Zero:** Appearing surfaces start at `>= 0.90` scale with subtle directional travel and optional soft focus.
- [ ] **Faster Exit than Enter:** Dismissal completes faster than opening (`exitSpeedBoost`).
- [ ] **Tactile Press Feedback:** Interactive triggers respond immediately on press (`pressScale`).
- [ ] **Keyboard & Reduced Motion:** Full keyboard control + clean opacity-fade fallback when `reducedMotion` is enabled.
- [ ] **Worst-Case Resilience:** Holds up cleanly across Normal, Long & RTL, Touch (44px+), and Colorful Background scenarios.

## 3. Tagged Interactive Parts (`data-studio-part`)
List the semantic parts exposed to Point-and-Pin and MCP `studio_highlight_part`:
- `trigger-btn` -> `src/specimen/SampleSpecimen.tsx`
- `specimen-surface` -> `src/specimen/SampleSpecimen.tsx`
- `specimen-chip` -> `src/specimen/SampleSpecimen.tsx`
