# Customer Arabic localization

What changes: the public customer site becomes bilingual English / Arabic (RTL), with locale in the URL. Staff stays English. Stored booking, catalog, and invoice keys stay English; Arabic is display-only.

Landing order: **PR-A → PR-B → PR-C → PR-D → PR-E**. Each PR branches from trunk after the previous merges (or stacks on the prior branch). None are independent.

```text
trunk
  └─ PR-A  locale shell + switcher (no string sweep)
       └─ PR-B  marketing chrome (home, footer, policy, shell)
            └─ PR-C  booking wizard chrome + validation display
                 └─ PR-D  catalog / areas display dictionary
                      └─ PR-E  RTL polish + confirmation/PDF display pass
```

Review-gated before merge: **PR-A** (routing/RTL interaction), **PR-C** (booking UX), **PR-D** (catalog naming), **PR-E** (visual RTL).

## Product calls (settled 2026-11-17)

1. Default locale: **en**
2. Bare `/`: **as-needed prefix** — `/`, `/book`, `/policy` stay English; Arabic only under `/ar/…`
3. Invoice PDF: **bilingual** in PR-E
4. Staff package copy: **display dictionary keyed by package id** (no staff Arabic fields in this program)

## Architecture (picked)

URL locale + typed message modules + display maps.

- Customer pages live under `app/[locale]/…`.
- Middleware **rewrites** unprefixed customer paths to `/en/…` without changing the browser URL; `/ar/…` is explicit.
- Visiting `/en/…` **redirects** to the unprefixed path (canonical English).
- `app/staff/**`, `app/api/**`, `app/inventory-image/**` stay outside the locale tree.
- Stored keys stay English. Arabic is display-only.

## PR-A — Locale shell

- [x] Depends on: settled product calls
- [x] Files: `lib/i18n/*`, `middleware.ts`, move customer routes to `app/[locale]/`, root `html` lang/dir via locale header, Noto Arabic on customer shell, `LocaleSwitcher` in home + book chrome
- [x] One change: locale resolution works; English URLs unchanged; `/ar` mirrors customer routes with `dir="rtl"`; **copy still English**; switcher preserves path
- [x] Result you see: `/` English LTR home; `/ar` same English copy, RTL + Arabic font; `/staff` unchanged
- [ ] Verification
  - [x] Unit: locale parse/reject, path helpers, en/ar message key parity
  - [x] Live: `/` LTR; `/ar` RTL; switcher `/`↔`/ar` and `/book/lets`↔`/ar/book/lets`; `/staff` ok
  - [ ] Perf: `/` TTFB within 100ms of pre-change local prod baseline
  - [ ] Review gate: yes (operator)

## PR-B — Marketing chrome

- [x] Depends on: PR-A
- [x] Files: `components/site/*`, policy, landing display strings, message files
- [x] One change: home/footer/hero/nav/policy chrome follow locale; policy shows one language
- [x] Verification: unit + live `/ar` home/policy (perf gate deferred)
- Contact rows stay Latin/LTR (phone, WhatsApp, Instagram); not translated

## PR-C — Booking wizard chrome

- [x] Depends on: PR-B
- [x] Files: wizard, pin-map, themed-select, book pages, validation display maps
- [x] One change: wizard chrome/errors/dock follow locale; posted values stay English
- [x] Verification: unit + live Arabic booking to details + staff sees English area

## PR-D — Catalog and areas display dictionary

- [x] Depends on: PR-C
- [x] Files: `lib/i18n/catalog/*`, consumers, hero captions
- [x] One change: package/item/area/benefit labels translate at render; fallback English
- [x] Verification: seed coverage test + live book in `ar` + staff English names

## PR-E — RTL polish + confirmation + bilingual PDF

- [x] Depends on: PR-D
- [x] Files: RTL CSS, done-view, confirmation invoice UI, `lib/operations/pdf.ts` bilingual chrome (keep parseable English line names)
- [x] One change: RTL polish + bilingual customer invoice chrome
- [x] Verification: screenshots + PDF open test both locales

## Out of scope

- Staff desk Arabic
- Translating stored quote lines / inventory keys
- Browser language auto-detect beyond default English unprefixed URLs
- Staff CMS translation fields
