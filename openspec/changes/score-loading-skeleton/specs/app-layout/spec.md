## ADDED Requirements

### Requirement: A loading state while a score is read

From the moment a score is chosen (uploaded, dropped, a sample, a `?sample=` link or an agent tool) until its parts are listed, the app SHALL show skeletons shaped like the parts, the score column on desktop and the transport bar, in a region named "Loading the score" marked busy, and the status line SHALL say which file is being read. Skeletons SHALL NOT animate when the system asks for reduced motion.

#### Scenario: Uploading a score

- **WHEN** the user uploads a MusicXML file
- **THEN** the "Loading the score" region appears before the parts do, and it is gone once the parts are listed

#### Scenario: A slow sample

- **GIVEN** the sample's file is slow to arrive
- **WHEN** the page opens with `?sample=satb-short`
- **THEN** the status line says "Reading “satb-short.musicxml”…", skeleton parts show, the page passes axe, and the parts replace the skeletons when the file arrives

#### Scenario: A file that can't be read

- **WHEN** the user uploads a file that is not MusicXML
- **THEN** the loading state ends, the error shows, and the current score stays
