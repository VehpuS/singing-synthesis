---
name: music-app-ui
description: "Design music and audio app UI with the conventions people already know from music players, DAWs and practice apps: transport and now-playing controls, mini player, queue, library, mixer with mute and solo, scrubbers and loop ranges, tempo and pitch, recording, and a shared music icon vocabulary. Use when building or reviewing playback, rehearsal, practice or recording screens, choosing music icons or badges, or when asked whether a music UI feels standard."
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Music app UI

Users arrive with habits from Apple Music, Spotify, GarageBand, Logic and practice apps. Match those habits before inventing anything. Adapted from the `music-ui-iconography` skills of choir-lms and singing-synthesis, and the player and mixer guidance in their `apple-hig-ios` and `laws-of-ux` copies. The app's own screens and icon set come from the project's design context (see `design-context`); on iPhone and iPad, also follow `apple-hig`.

Draw new or changed player, mixer and library screens with `ui-mocks` before building them.

## Transport and now playing

- Play and pause are one control that swaps its icon with the state; never show both at once.
- Transport order is fixed: previous or skip back, play/pause, next or skip forward. Do not repurpose these controls.
- Play/pause is the visually dominant control; the rest share its size but carry less weight.
- Every transport button has a 44 × 44 pt hit region and a pressed state.
- Skip-by-seconds buttons say how far ("Back 15 seconds") in their accessible name and, where space allows, on the icon.
- Respond to lock-screen, Control Center and headphone controls only while the app owns playback (Media Session on the web).
- Loading before playback starts shows a spinner inside the play button, not elsewhere.

## Mini player and full player

- A mini player stays above the tab bar while something plays: title, play/pause and next at minimum.
- Tapping it opens the full player as a sheet with a grabber; swipe down returns to the mini player.
- Marquee scrolling only for titles that overflow; never for short ones, and not with Reduce Motion on.

## Scrubber and loop ranges

- Time runs from the leading edge to the trailing edge, with elapsed time at the start and remaining or total at the end.
- The position updates live while dragging, not only on release.
- A loop or A-B range uses two distinct handles with in and out icons, a filled span between them, and a time label next to each handle when precision matters.
- Do not use a plain slider for system volume on iOS; use the system volume view.

## Queue and library

- The queue (Up Next) is a list icon that shows a selected state while open, with reorder handles and swipe to remove.
- Library rows show title and secondary detail (artist, part, duration); a chevron when the row opens a child view.
- Context menus on tracks: Play, Play Next, Add to Playlist, then share, then Remove last as destructive.
- Search is for finding; sort and filter are list tools. Keep the magnifier for search only.

## Mixer and parts

- A track or part row reads, from the leading edge: name, mute, solo, volume, then secondary actions.
- Mute is a slashed speaker while muted and a plain speaker otherwise. Solo is a headphones glyph or an `S` toggle, with the accent fill only while soloed. Never reuse the speaker icon for solo.
- Both are toggles that expose their state (`aria-pressed` on the web) and name the part ("Mute Alto").
- When any part is soloed, show the others as implicitly muted, without changing their own mute state.
- Volume uses a slider with a dB or percentage value for assistive technology.

## Tempo, pitch and practice tools

- Tempo is shown in BPM or as a percentage of the original, with a one-tap reset to 100%.
- Pitch or key shifts in semitones, with a visible reset.
- Count-in and metronome are toggles near the transport, not buried in settings.
- Changing tempo, pitch or loop never restarts playback unless the user asked.

## Recording

- Record is a red circle and the only red control in the transport; while recording, show elapsed time and a level meter.
- Stopping a recording never discards it silently: keep it, or ask before deleting.
- Ask for microphone permission at the moment of recording, with a sentence on why.

## Audio behavior people expect

- Playback continues with the screen locked and the silent switch on, for a player or rehearsal app (playback audio session).
- Audio routes to AirPlay, Bluetooth or headphones without stopping; the output picker is separate from volume.
- After an interruption (a call), resume only when the system says playback should resume.

## Icon vocabulary

Use the platform's symbols (SF Symbols on Apple platforms) or the app's icon set from the design context, matched by meaning. Do not copy proprietary artwork. Based on Apple's [symbols used in Music on Mac](https://support.apple.com/guide/music/mus131245dbe/mac).

| Intent | Treatment | SF Symbol |
|---|---|---|
| Play / pause | standard transport glyph that swaps with state | `play.fill` / `pause.fill` |
| Next / previous | track skip | `forward.end.fill` / `backward.end.fill` |
| Skip by seconds | arrow with the number | `goforward.15` / `gobackward.15` |
| Queue / Up Next | stacked lines, selected while open | `list.bullet` |
| Shuffle | crossing arrows, accent only when on | `shuffle` |
| Repeat all / one | loop arrows; repeat one adds a 1 | `repeat` / `repeat.1` |
| Loop range | loop arrows with in and out markers | `repeat` with handles |
| Lyrics | quote or lyric lines; a panel toggle, not a mode | `quote.bubble` |
| Favorite | heart outline, filled when on | `heart` / `heart.fill` |
| Add to library or playlist | plus tied to the collection | `plus` / `text.badge.plus` |
| Download | down arrow; distinct can-download, downloading and downloaded states | `arrow.down.circle` |
| Mute / volume | speaker; slashed when muted | `speaker.wave.2.fill` / `speaker.slash.fill` |
| Solo | headphones or an S toggle | `headphones` |
| Output route | AirPlay or route glyph, separate from volume | `airplayaudio` |
| Record | red circle | `record.circle` |
| Metronome / count-in | metronome glyph | `metronome` |
| Search | magnifier, for search only | `magnifyingglass` |
| Sort / filter | sort or funnel, in list tools only | `arrow.up.arrow.down` / `line.3.horizontal.decrease` |
| Unavailable, cloud-only, syncing | status badge with text, never a primary action | `exclamationmark.circle` / `icloud` |
| Lossless, Explicit and similar | readable text badges, not lone icons | n/a |

Rules:

- One icon per intent across the app; filled for high emphasis, outline for secondary, one weight per control row.
- Do not mix metaphor families (hearts and stars) unless the product means different things by them.
- Uncommon or stateful icons get a nearby label or tooltip; every icon-only control has an accessible name that describes the action, not the shape.
- Toggled, disabled, loading and unavailable states are visible without relying on color.

## Workflow

1. List the music actions and passive states on the screen.
2. Map each to the sections and icon table above.
3. Prefer the platform's or the app's existing symbols; add custom artwork only when nothing carries the meaning.
4. Record any mapping that was a judgment call in the design context's rules, so later sessions stay consistent.
