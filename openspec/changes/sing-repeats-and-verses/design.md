# Design: Sing repeats and verses

## Decision 1: Put the measures in sung order before anything is read from them

`readPlayOrder` (`src/musicXmlParsing/playOrder.ts`) turns the marks at the barlines into a list of measures, each with the verse wanted there. `musicXMLToEvents` reads the measures from that list instead of the written one. Times, lyrics, both engines' input, playback and downloads follow without a change, since they all come from those events.

- Marks are read from every part and joined: some programs write da capo and segno in the first part only.
- After a da capo or dal segno, repeats aren't taken again and the last ending is sung, as is the custom. After a jump to the coda they are.
- A repeat with no count is sung twice, or once for each verse when the passage has more than two. A count in the file wins. With numbered endings, the highest number is the count.
- Going back restores the tempo and divisions the measure had the first time.
- A passage is sung at most 12 times, and a score that would unfold to over 5,000 measures is sung straight through, so a damaged or hostile file can't hang the page.

Alternative: join copies of the finished audio. Cheaper to sing, but each verse has other words, and a voice would break at every join.

## Decision 2: The verse for each time through

The verse wanted is the time the measure is sung (or the number of the repeat's pass, in an ending first reached on pass 2). In a passage that doesn't have that verse, counting starts again from its first: a refrain with one line of words is sung with it every time, and the return of a first section after a da capo sings verse 1 again when both verses were sung.

Each run of measures that want the same verse is chosen on its own (`findSungLyrics`), with F.15's rule for notes the verse has no word for: they hold the word before, unless the verse has nothing for a whole measure or more.

Known limits:

- A translation printed as a second verse is sung as one. The Verses control sings either alone.
- A verse's melisma over a whole measure in which another verse has words sings those words there (F.15).

## Decision 3: What Verses offers

| Score | Choices, the usual one first |
| --- | --- |
| Several verses, no repeats | Verse 1, Verse 2, …; All, one after another |
| Repeats that reach every verse | All, one after another; Verse 1, … |
| Repeats that don't (a hymn whose refrain repeats) | As the repeats are written; All, one after another; Verse 1, … |

A hymn with no repeat marks starts on verse 1 and not on all of them, because the score doesn't ask for more, and four verses take four times as long to sing. "All" there sings the whole score once for each verse. A single verse goes once through without repeats, with that verse's ending.

"Several verses" means that some note has words in more than one. Two voices on a staff whose lyrics are numbered 1 and 2 are not verses.

The choice reads the score again, off the page like the first time. Voices, languages and the mix stay, since the parts are the same. Edited lyrics can't: the words belong to other notes. So the app asks first when any part has edits.

## Decision 4: Numbers

eSpeak already reads "2" as its word in every language it has (checked: the audio of "2" and "two" is the same), so Sinsy's input keeps a number that stands alone. Next to letters a number is left out, as before: "1. Praise" numbers the verse. oddvoices, singing English, gets the word from a table up to twelve. Each word there has one syllable, because a second would take the next note's place: "sev'n" and "lev'n" (counted with the live engine). Larger numbers stay on "ah" there. In other languages oddvoices already takes eSpeak's pronunciation.

## Viewports

The control is a select 44 px high above the parts, under the lyrics language row when both show, at its own width. The longest label ("As the repeats are written") fits phone portrait (390 × 844). In phone landscape (844 × 390) it scrolls with the parts. On desktop (1440 × 900) it tops the part column. The question about edited lyrics is a small dialog at every size.
