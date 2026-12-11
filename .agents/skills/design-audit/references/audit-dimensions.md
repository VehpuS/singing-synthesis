# Audit Dimensions

Score each surface against these dimensions, at phone portrait, phone landscape
and desktop.

| #   | Dimension              | What to evaluate in this repo                                                                                      |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Visual hierarchy       | Is the primary action obvious: upload when empty, play when parts are ready?                                       |
| 2   | Spacing and rhythm     | Are gaps, card padding, and section transitions consistent across shell, part cards, and dialogs?                 |
| 3   | Typography             | Is the type scale consistent between header, part names, lyrics, and secondary metadata?                          |
| 4   | Color                  | Do surfaces, borders, and accents come from the theme tokens and stay readable in light and dark?                 |
| 5   | Alignment and grid     | Do the transport bar, part cards, and score viewer align inside one page gutter?                                  |
| 6   | Components             | Are part cards, chips, icon buttons, and menus reused consistently rather than re-styled per use?                 |
| 7   | Iconography            | Do transport, mute, solo, download, and edit icons use one semantic vocabulary?                                    |
| 8   | Motion and transitions | Do accordions, dialogs, and progress feel intentional, and respect `prefers-reduced-motion`?                       |
| 9   | Empty states           | Does the empty app explain what a MusicXML file is and lead to the upload action?                                  |
| 10  | Loading states         | Are app, voice, and per-part synthesis progress informative and visually stable (no layout shift)?                 |
| 11  | Error states           | Do voice-load, parse, and synthesis failures explain recovery paths clearly?                                       |
| 12  | Theming                | Does the app feel cohesive, without the Vite template's leftover styles or rogue `sx` values?                      |
| 13  | Density                | Is a 6–8 part score scannable on a phone without wasting width or collapsing touch targets?                        |
| 14  | Responsiveness         | Do the layout, transport bar, and score viewer behave in portrait, landscape (short height), and wide desktop?     |
| 15  | Accessibility          | Contrast, 44 × 44 px targets, accessible names, keyboard operation, focus order, screen-reader status, text zoom. |

## Recommended Audit Order

1. Shared shell and empty state
2. Transport bar
3. Part list and part cards
4. Score viewer
5. Lyrics editing and other dialogs
6. About, license, phoneme guide
