# Scope Discipline

Keep design work visually focused unless the user expands the scope.

## Touch

- part card, dialog, and shell styling
- spacing, typography, and alignment
- icon and label treatments
- dialog presentation polish
- accessible labels, hints, and contrast fixes
- low-risk copy tightening for clarity

## Do Not Touch

- MusicXML parsing in `src/musicXmlParsing/`
- the oddvoices JSON conversion in `src/oddVoiceJSON/` (its tests pin the output)
- the synthesis worker, client and hook in `src/oddvoices/` and `useGenerateAudio`
- the playback engine's timing and graph, unless the change is about playback
- the C++ / WebAssembly build and the GitHub Pages deploy workflow

## Decision Tree

- If the improvement is purely visual, proceed.
- If it needs one new view prop or local UI state, proceed and note it.
- If it changes synthesis inputs, playback semantics, file formats, or downloads, stop and confirm scope.

## Ask Before Proceeding

Use this when the design implies a product decision:

"I noticed the current UI would need a behavior change to support this design cleanly. Before I design for that, do you want the scope to include [specific behavior change]?"
