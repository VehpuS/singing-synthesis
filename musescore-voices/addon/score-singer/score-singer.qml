// SPDX-License-Identifier: GPL-3.0-only
//
// Score Singer's live words: from when a score is opened, it reads the score again and again, and writes what the Score Singer instrument needs of it (src/musescoreVoices/liveScore.ts says how) to a file in the
// computer's temporary folder. It has no window, never changes the score, and ends with MuseScore.
//
// MuseScore 4 tells a plugin nothing about edits, so this looks for them. It reads for a few milliseconds at a time to
// keep out of the way, and holds on to nothing in the score between those times, because an edit can remove it.
import QtQuick
import MuseScore 3.0
import FileIO 3.0

MuseScore {
    id: root

    title: "Score Singer"
    description: "Has the Score Singer sound sing your changes as you make them, without saving."
    version: "1.0"
    requiresScore: true

    readonly property int sliceMs: 8
    readonly property int betweenSlicesMs: 25
    readonly property int betweenPassesMs: 400
    readonly property int betweenLooksMs: 1000
    readonly property int beatMs: 2000
    /// Tells this run of the add-on from another in the same MuseScore.
    readonly property string runId: String(Date.now())

    property string base: ""
    property string written: ""
    property double lastBeat: 0
    /// The pass through the score that is under way.
    property var pass: null

    FileIO { id: scoreFile }
    FileIO { id: beatFile }
    /// There while an instrument wants the score.
    FileIO { id: wantedFile }
    QProcess { id: shell }

    onRun: {
        base = scoreFile.tempPath() + "/score-singer-" + processId();
        scoreFile.source = base + ".json";
        beatFile.source = base + ".on";
        wantedFile.source = base + ".wanted";
        replace(beatFile, runId);
        lastBeat = Date.now();
        clock.start();
    }

    Timer {
        id: clock
        interval: root.betweenSlicesMs
        repeat: true
        onTriggered: {
            if (!root.beat()) {
                stop();
                return;
            }
            if (!root.pass && !wantedFile.exists()) {
                interval = root.betweenLooksMs;
                return;
            }
            var isDone = true;
            try {
                isDone = root.readOn();
            } catch (error) {
                // The score changed under the reader. The next pass starts afresh.
                root.pass = null;
            }
            interval = isDone ? root.betweenPassesMs : root.betweenSlicesMs;
        }
    }

    /// Writes a file anew. MuseScore allows a plugin the temporary folder, but on a Mac it refuses to write over a file
    /// in there: that folder is a link, and only a file that exists is looked up where the link leads.
    function replace(file, text) {
        if (file.exists()) file.remove();
        return file.write(text);
    }

    /// The number of the MuseScore that runs this, which the instrument in it knows too.
    function processId() {
        shell.startWithArgs("/bin/sh", ["-c", "echo $PPID"]);
        shell.waitForFinished(3000);
        return parseInt(String(shell.readAllStandardOutput()), 10) || 0;
    }

    /// Shows the instrument that this still runs, and says whether it should: starting the add-on again ends this run.
    function beat() {
        var now = Date.now();
        if (now - lastBeat < beatMs) return true;
        if (beatFile.exists() && Number(beatFile.read()) > Number(runId)) return false;
        replace(beatFile, runId);
        lastBeat = now;
        return true;
    }

    /// Goes on with the pass for a moment. True when there is nothing more to read for now.
    function readOn() {
        var score = curScore;
        // A part's own tab shows only that part, so the score waits as it is until its own tab is back.
        if (!score || isPartScore(score)) {
            pass = null;
            return true;
        }
        if (!pass || pass.name !== score.scoreName || pass.measures !== score.nmeasures || pass.tracks !== score.ntracks) {
            pass = startPass(score);
        }
        var until = Date.now() + sliceMs;
        while (pass.line < pass.lines.length) {
            if (Date.now() >= until) return false;
            readNotes(score, until);
        }
        var text = finishPass(pass);
        pass = null;
        // The computer may clear its temporary folder.
        if ((text !== written || !scoreFile.exists()) && replace(scoreFile, text)) written = text;
        return true;
    }

    function isPartScore(score) {
        var excerpts = score.excerpts;
        for (var i = 0; i < excerpts.length; i++) {
            if (excerpts[i].partScore && excerpts[i].partScore.is(score)) return true;
        }
        return false;
    }

    // The bars

    function startPass(score) {
        var next = {
            name: score.scoreName, measures: score.nmeasures, tracks: score.ntracks,
            bars: [], starts: [], parts: [], lines: [], line: 0, tick: 0, repeats: []
        };
        for (var measure = score.firstMeasure; measure; measure = measure.nextMeasure) {
            var bar = { length: measure.ticks.ticks, clock: {} };
            if (measure.repeatStart) bar.forward = true;
            if (measure.repeatEnd) bar.times = measure.repeatCount || 2;
            var signs = signsOf(measure);
            if (signs.length) bar.signs = signs;
            next.starts.push(measure.tick.ticks);
            next.bars.push(bar);
        }
        readEndings(score, next);
        var parts = score.parts;
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            if (part.hasDrumStaff) continue;
            var lines = [];
            for (var track = part.startTrack; track < part.endTrack; track++) {
                lines.push([]);
                next.lines.push({ track: track, notes: lines[lines.length - 1] });
            }
            next.parts.push({ name: plain(part.longName || part.partName), lines: lines });
        }
        return next;
    }

    function signsOf(measure) {
        var signs = [];
        var elements = measure.elements;
        for (var i = 0; i < elements.length; i++) {
            var element = elements[i];
            if (element.type === Element.JUMP) signs.push(element.jumpTo === "start" ? "daCapo" : "dalSegno");
            if (element.type !== Element.MARKER) continue;
            switch (element.markerType) {
            case MarkerType.SEGNO:
            case MarkerType.VARSEGNO: signs.push("segno"); break;
            case MarkerType.CODA:
            case MarkerType.VARCODA:
            case MarkerType.CODETTA: signs.push("coda"); break;
            case MarkerType.FINE: signs.push("fine"); break;
            case MarkerType.TOCODA:
            case MarkerType.TOCODASYM: signs.push("toCoda"); break;
            }
        }
        return signs;
    }

    function readEndings(score, into) {
        var spanners = score.spanners;
        for (var i = 0; i < spanners.length; i++) {
            var spanner = spanners[i];
            if (spanner.type !== Element.VOLTA) continue;
            var from = spanner.spannerTick.ticks;
            var first = barAt(into, from);
            var last = barAt(into, from + spanner.spannerTicks.ticks - 1);
            into.bars[first].endingStart = String(spanner.volta_ending).split(/[^0-9]+/).filter(Boolean).map(Number);
            into.bars[last].endingStop = true;
        }
    }

    /// The bar that a tick is in.
    function barAt(into, tick) {
        var low = 0, high = into.starts.length - 1;
        while (low < high) {
            var middle = (low + high + 1) >> 1;
            if (into.starts[middle] <= tick) low = middle;
            else high = middle - 1;
        }
        return low;
    }

    // The notes

    /// Reads on in the pass's line, until the time given or the line's end.
    function readNotes(score, until) {
        var line = pass.lines[pass.line];
        var cursor = score.newCursor();
        cursor.track = line.track;
        if (pass.tick) cursor.rewindToTick(pass.tick);
        else cursor.rewind(Cursor.SCORE_START);
        while (cursor.segment) {
            if (Date.now() >= until) {
                pass.tick = cursor.tick;
                return;
            }
            readElement(cursor, line);
            cursor.next();
        }
        pass.line++;
        pass.tick = 0;
    }

    function readElement(cursor, line) {
        var tick = cursor.tick;
        var bar = barAt(pass, tick);
        var at = tick - pass.starts[bar];
        var clock = pass.bars[bar].clock;
        if (!clock[at]) clock[at] = [Math.round(cursor.time(true) * 1000) / 1000, cursor.tempo];
        var element = cursor.element;
        if (element.type === Element.MEASURE_REPEAT) pass.repeats.push([line, bar]);
        if (element.type !== Element.CHORD) return;
        var pitches = [];
        var notes = element.notes;
        for (var n = 0; n < notes.length; n++) {
            var note = notes[n];
            if (note.play) pitches.push([note.pitch + (note.tuning || 0) / 100, note.tieForward ? 1 : 0]);
        }
        if (pitches.length) {
            line.notes.push([bar, at, element.actualDuration.ticks, pitches, isStaccato(element) ? 1 : 0, lyricsOf(element)]);
        }
    }

    function isStaccato(chord) {
        var articulations = chord.articulations || [];
        for (var i = 0; i < articulations.length; i++) {
            var symbol = articulations[i].symbol;
            if (symbol === SymId.articStaccatoAbove || symbol === SymId.articStaccatoBelow) return true;
        }
        return false;
    }

    function lyricsOf(chord) {
        var words = [];
        var lyrics = chord.lyrics;
        for (var i = 0; i < lyrics.length; i++) {
            var text = plain(lyrics[i].text);
            var syllabic = lyrics[i].syllabic;
            if (text) words.push([lyrics[i].verse + 1, syllabic === Lyrics.BEGIN || syllabic === Lyrics.MIDDLE ? 1 : 0, text]);
        }
        return words;
    }

    /// A text without its fonts and styles, with the join between two syllables as the app writes it.
    function plain(text) {
        return String(text || "")
            .replace(/<sym>lyricsElision[^<]*<\/sym>/g, "‿").replace(/<sym>space<\/sym>/g, " ").replace(/<sym>[^<]*<\/sym>/g, "")
            .replace(/<[^>]*>/g, "")
            .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&")
            .replace(/[\uE550-\uE552]/g, "‿").replace(/[\uE000-\uF8FF]/g, "")
            .trim();
    }

    function finishPass(done) {
        var bars = done.bars.map(function(bar) {
            var clock = Object.keys(bar.clock).map(function(at) { return [Number(at)].concat(bar.clock[at]); });
            return Object.assign({}, bar, { clock: clock.sort(function(x, y) { return x[0] - y[0]; }) });
        });
        for (var b = 0; b + 1 < bars.length; b++) {
            var signs = bars[b].signs || [];
            var turnsBack = bars[b].times || signs.indexOf("daCapo") >= 0 || signs.indexOf("dalSegno") >= 0;
            // MuseScore gives the time a bar is first played, which is right after this one unless this one turns back.
            if (!turnsBack && bars[b + 1].clock.length) bars[b].end = bars[b + 1].clock[0][1];
        }
        // A repeat sign (%) stands for the bar before it.
        for (var r = 0; r < done.repeats.length; r++) {
            var notes = done.repeats[r][0].notes, bar = done.repeats[r][1];
            notes.filter(function(note) { return note[0] === bar - 1; })
                .forEach(function(note) { notes.push([bar].concat(note.slice(1))); });
        }
        return JSON.stringify({ name: plain(done.name), bars: bars, parts: done.parts });
    }
}
