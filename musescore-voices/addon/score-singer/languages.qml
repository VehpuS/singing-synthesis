// SPDX-License-Identifier: GPL-3.0-only
//
// The "Lyrics languages" panel: a small window beside the score that follows what is selected in it, and says which
// language the voices sing it in. What it shows and does is in the app's code (src/musescoreVoices/panel.ts, bundled as
// rules.js); this reads the score, draws the panel, and keeps the choices in the score's properties, where the voices
// and the app find them.
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import MuseScore 3.0
import FileIO 3.0
import Muse.Ui
import Muse.UiComponents

import "rules.js" as Rules
import "score.js" as ScoreFile

MuseScore {
    id: root

    title: "Lyrics languages"
    description: "Choose the languages that your lyrics are sung in: for the song, for the bars or the words you select."
    version: "1.1"
    pluginType: "dialog"
    requiresScore: true

    width: 360
    height: 560

    readonly property int margin: 16
    readonly property int followEveryMs: 200
    readonly property int readEveryMs: 1000
    readonly property int sliceMs: 8

    property var panel: null
    /// What the panel shows (PanelView in panel.ts).
    property var view: null
    /// Why there is nothing to choose, if there isn't.
    property string problem: ""
    /// Which language is being picked from the whole list: "song", "selected", or none.
    property string picking: ""

    /// The pass through the score that is under way, and the last one's result, as text.
    property var pass: null
    property string lastRead: ""
    property double lastPass: 0

    onRun: {
        if (ScoreFile.isPanelOpen()) {
            ScoreFile.panel.isWanted = true;
            quit();
            return;
        }
        panel = new Rules.ScoreSinger.LanguagesPanel();
        follow();
        clock.start();
    }

    Component.onDestruction: if (panel) ScoreFile.panel.seenAt = 0

    Timer {
        id: clock
        interval: root.followEveryMs
        repeat: true
        onTriggered: root.follow()
    }

    // Reading the score, a few milliseconds at a time

    function follow() {
        ScoreFile.panel.seenAt = Date.now();
        if (ScoreFile.panel.isWanted) {
            ScoreFile.panel.isWanted = false;
            root.Window.window.raise();
            root.Window.window.requestActivate();
        }
        var score = curScore;
        if (!score) {
            problem = "Open a score to choose its languages.";
            return;
        }
        if (ScoreFile.isPartScore(score)) {
            problem = "Languages are for the whole score. Go to its own tab to choose them.";
            pass = null;
            return;
        }
        problem = "";
        try {
            if (!pass && Date.now() - lastPass >= readEveryMs) pass = startPass(score);
            if (pass && readOn(score)) {
                finishPass(score, pass);
                pass = null;
                lastPass = Date.now();
            }
            // Before the first pass is done, there are no words to select.
            if (!lastRead) return;
            panel.select(selection(score));
        } catch (error) {
            // The score changed under the reader.
            pass = null;
        }
        show();
    }

    function show() {
        var next = panel.view();
        if (JSON.stringify(next) !== JSON.stringify(view)) view = next;
    }

    function startPass(score) {
        var next = { bars: [], end: 0, parts: [], lines: [], line: 0, tick: 0 };
        for (var measure = score.firstMeasure; measure; measure = measure.nextMeasure) {
            next.bars.push({ number: ScoreFile.numberOf(measure), start: measure.tick.ticks });
            next.end = measure.tick.ticks + measure.ticks.ticks;
        }
        var parts = score.parts;
        for (var p = 0; p < parts.length; p++) {
            if (parts[p].hasDrumStaff) continue;
            next.parts.push({ index: p, name: ScoreFile.nameOf(parts[p]) });
            for (var track = parts[p].startTrack; track < parts[p].endTrack; track++) {
                next.lines.push({ part: p, track: track, syllables: [] });
            }
        }
        return next;
    }

    /// Goes on with the pass for a moment. True when it is done.
    function readOn(score) {
        var until = Date.now() + sliceMs;
        while (pass.line < pass.lines.length) {
            var line = pass.lines[pass.line];
            var cursor = score.newCursor();
            cursor.track = line.track;
            if (pass.tick) cursor.rewindToTick(pass.tick);
            else cursor.rewind(Cursor.SCORE_START);
            while (cursor.segment) {
                if (Date.now() >= until) {
                    pass.tick = cursor.tick;
                    return false;
                }
                if (cursor.element.type === Element.CHORD) readLyrics(cursor.element, cursor.tick, line.syllables);
                cursor.next();
            }
            pass.line++;
            pass.tick = 0;
        }
        return true;
    }

    function readLyrics(chord, tick, into) {
        var lyrics = chord.lyrics;
        for (var i = 0; i < lyrics.length; i++) {
            var text = ScoreFile.plain(lyrics[i].text);
            var syllabic = lyrics[i].syllabic;
            var isHyphened = syllabic === Lyrics.BEGIN || syllabic === Lyrics.MIDDLE;
            if (text) into.push([tick, lyrics[i].verse + 1, isHyphened ? 1 : 0, text]);
        }
    }

    function finishPass(score, done) {
        var saved = score.metaTag(Rules.ScoreSinger.SAVED_LANGUAGES);
        var read = {
            bars: done.bars, end: done.end, parts: done.parts,
            lines: done.lines.map(function(line) { return { part: line.part, syllables: line.syllables }; })
        };
        var text = JSON.stringify([read, saved]);
        if (text === lastRead) return;
        lastRead = text;
        panel.read(read, saved);
    }

    // What is selected

    function partOfTrack(score, track) {
        var parts = score.parts;
        for (var p = 0; p < parts.length; p++) {
            if (track >= parts[p].startTrack && track < parts[p].endTrack) return p;
        }
        return -1;
    }

    function selection(score) {
        var selected = score.selection;
        if (selected.isRange) {
            var parts = [];
            for (var staff = selected.startStaff; staff < selected.endStaff; staff++) {
                var part = partOfTrack(score, staff * 4);
                if (parts.indexOf(part) < 0) parts.push(part);
            }
            var end = selected.endSegment;
            return {
                kind: "range", from: selected.startSegment.tick, parts: parts,
                to: end ? end.tick : score.lastMeasure.tick.ticks + score.lastMeasure.ticks.ticks
            };
        }
        var items = [];
        var elements = selected.elements;
        for (var i = 0; i < elements.length; i++) {
            var element = elements[i];
            if (element.type !== Element.LYRICS && element.type !== Element.NOTE) continue;
            var item = { part: partOfTrack(score, element.track), tick: element.parent.parent.tick };
            if (element.type === Element.LYRICS) item.verse = element.verse + 1;
            items.push(item);
        }
        return items.length ? { kind: "items", items: items } : null;
    }

    /// Selects a listed change's place in the score.
    function select(index) {
        var score = curScore;
        var place = panel.placeOfChange(index);
        if (!score || !place) return;
        var end = score.lastMeasure.tick.ticks + score.lastMeasure.ticks.ticks;
        var first = score.parts[place.parts[0]], last = score.parts[place.parts[place.parts.length - 1]];
        // Between these two MuseScore draws the score again, with what is selected.
        score.startCmd();
        score.selection.selectRange(place.from, place.to === undefined ? end + 1 : place.to, first.startTrack / 4, last.endTrack / 4);
        score.endCmd();
        follow();
    }

    // Choosing

    /// Keeps what a choice gives in the score.
    function keep(saved) {
        var score = curScore;
        if (!score) return;
        score.setMetaTag(Rules.ScoreSinger.SAVED_LANGUAGES, saved);
        markAsChanged(score);
        lastRead = "";
        lastPass = 0;
        show();
        // The buttons are made anew, so the keyboard goes on from what was done, which a screen reader then says.
        (view.canUndo ? undoButton : songButton).navigation.requestActive();
    }

    /// Has MuseScore ask to save the score. A property isn't a change to it, so this makes one that comes to nothing.
    function markAsChanged(score) {
        var element = null;
        for (var segment = score.firstMeasure.firstSegment; segment && !element; segment = segment.next) {
            element = segment.elementAt(0);
        }
        if (!element) return;
        var isVisible = element.visible;
        score.startCmd("Lyrics languages");
        element.visible = !isVisible;
        element.visible = isVisible;
        score.endCmd();
    }

    function pick(language) {
        var isSong = picking === "song";
        picking = "";
        keep(isSong ? panel.singSongIn(language) : panel.sing(language));
    }

    /// Back to the button that opened the list, for the keyboard and a screen reader.
    function stopPicking() {
        var button = picking === "song" ? songButton : otherButton;
        picking = "";
        button.navigation.requestActive();
    }

    // The panel

    NavigationSection {
        id: section
        name: "LyricsLanguages"
        type: NavigationSection.Exclusive
        enabled: root.visible
        order: 1
    }

    Rectangle {
        anchors.fill: parent
        color: ui.theme.backgroundPrimaryColor
    }

    StyledTextLabel {
        anchors.fill: parent
        anchors.margins: root.margin
        visible: root.problem !== ""
        text: root.problem
        wrapMode: Text.Wrap
    }

    StyledFlickable {
        id: page
        anchors.fill: parent
        anchors.margins: root.margin - focusRing
        visible: root.problem === "" && root.view !== null && root.picking === ""
        contentHeight: content.implicitHeight + 2 * focusRing

        /// Room for the outline of what the keyboard is on.
        readonly property int focusRing: 4

        ColumnLayout {
            id: content
            x: page.focusRing
            y: page.focusRing
            width: page.width - 2 * page.focusRing
            spacing: 12

            RowLayout {
                spacing: 8

                StyledTextLabel { text: "Song sung in" }

                FlatButton {
                    id: songButton
                    navigation.panel: NavigationPanel { name: "Song"; section: section; order: 1; direction: NavigationPanel.Both }
                    text: root.view ? root.view.song : ""
                    accessible.name: "Song sung in " + text + ". Change"
                    onClicked: root.picking = "song"
                }

                StyledTextLabel {
                    visible: root.view !== null && root.view.isGuessed
                    text: "guessed"
                    opacity: 0.8
                }
            }

            StyledTextLabel {
                text: "Selected in the score"
                font: ui.theme.bodyBoldFont
            }

            Rectangle {
                Layout.fillWidth: true
                implicitHeight: selectedContent.implicitHeight + 24
                color: ui.theme.backgroundSecondaryColor
                border.color: ui.theme.strokeColor
                radius: 4

                ColumnLayout {
                    id: selectedContent
                    readonly property var selected: root.view && root.view.selected ? root.view.selected : null
                    x: 12
                    y: 12
                    width: parent.width - 24
                    spacing: 10

                    NavigationPanel {
                        id: selectedNavigation
                        name: "Selected"
                        section: section
                        order: 2
                        direction: NavigationPanel.Both
                        accessible.name: selectedContent.selected ? selectedContent.selected.title : "Selected in the score"
                    }

                    StyledTextLabel {
                        Layout.fillWidth: true
                        text: selectedContent.selected ? selectedContent.selected.title : "Select bars or words in the score."
                        font: selectedContent.selected ? ui.theme.largeBodyBoldFont : ui.theme.bodyFont
                        horizontalAlignment: Text.AlignLeft
                        wrapMode: Text.Wrap
                    }

                    Choices {
                        choices: selectedContent.selected ? selectedContent.selected.parts : []
                        current: selectedContent.selected ? selectedContent.selected.partsValue : ""
                        navigationPanel: selectedNavigation
                        firstRow: 0
                        onChosen: function(value) {
                            root.panel.choosePartsFor(value);
                            root.show();
                        }
                    }

                    Choices {
                        choices: selectedContent.selected ? selectedContent.selected.verses : []
                        current: selectedContent.selected ? selectedContent.selected.versesValue : ""
                        navigationPanel: selectedNavigation
                        firstRow: 100
                        onChosen: function(value) {
                            root.panel.chooseVersesFor(value);
                            root.show();
                        }
                    }

                    StyledTextLabel {
                        visible: selectedContent.selected !== null
                        text: "Sing in"
                    }

                    Flow {
                        Layout.fillWidth: true
                        visible: selectedContent.selected !== null
                        spacing: 8

                        Repeater {
                            model: selectedContent.selected ? selectedContent.selected.languages : []

                            FlatButton {
                                required property var modelData
                                required property int index
                                navigation.panel: selectedNavigation
                                navigation.row: 200
                                navigation.column: index
                                text: modelData.name
                                accessible.name: "Sing in " + text
                                minWidth: 64
                                onClicked: root.keep(root.panel.sing(modelData.language))
                            }
                        }

                        FlatButton {
                            id: otherButton
                            navigation.panel: selectedNavigation
                            navigation.row: 200
                            navigation.column: 100
                            text: "Other…"
                            accessible.name: "Sing in another language"
                            minWidth: 64
                            onClicked: root.picking = "selected"
                        }

                        FlatButton {
                            navigation.panel: selectedNavigation
                            navigation.row: 200
                            navigation.column: 101
                            text: "Automatic"
                            minWidth: 64
                            enabled: selectedContent.selected !== null && selectedContent.selected.canClear
                            onClicked: root.keep(root.panel.automatic())
                        }
                    }
                }
            }

            StyledTextLabel {
                Layout.fillWidth: true
                visible: text !== ""
                text: root.view ? root.view.message : ""
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
            }

            RowLayout {
                visible: root.view !== null && (root.view.canUndo || root.view.canChangeInside)
                spacing: 8

                NavigationPanel {
                    id: messageNavigation
                    name: "Last change"
                    section: section
                    order: 3
                    direction: NavigationPanel.Both
                }

                FlatButton {
                    visible: root.view !== null && root.view.canChangeInside
                    navigation.panel: messageNavigation
                    navigation.row: 0
                    navigation.column: 0
                    text: "Change them too"
                    minWidth: 64
                    onClicked: root.keep(root.panel.changeInside())
                }

                FlatButton {
                    id: undoButton
                    visible: root.view !== null && root.view.canUndo
                    navigation.panel: messageNavigation
                    navigation.row: 0
                    navigation.column: 1
                    text: "Undo"
                    accessible.name: root.view && root.view.message ? root.view.message + " Undo" : "Undo"
                    minWidth: 64
                    onClicked: root.keep(root.panel.undo())
                }
            }

            StyledTextLabel {
                text: "Changes"
                font: ui.theme.bodyBoldFont
            }

            StyledTextLabel {
                visible: root.view !== null && root.view.changes.length === 0
                text: "None yet."
            }

            NavigationPanel {
                id: changesNavigation
                name: "Changes"
                section: section
                order: 4
                direction: NavigationPanel.Both
            }

            Repeater {
                model: root.view ? root.view.changes : []

                RowLayout {
                    id: change
                    required property var modelData
                    required property int index
                    Layout.fillWidth: true
                    spacing: 4

                    ListItemBlank {
                        Layout.fillWidth: true
                        implicitHeight: Math.max(44, words.implicitHeight + 12)
                        navigation.panel: changesNavigation
                        navigation.row: change.index
                        navigation.column: 0
                        navigation.accessible.name: change.modelData.language + ", " + change.modelData.where
                        onClicked: root.select(change.index)

                        Column {
                            id: words
                            anchors.verticalCenter: parent.verticalCenter
                            x: 8
                            width: parent.width - 16

                            StyledTextLabel {
                                width: parent.width
                                text: change.modelData.language
                                font: ui.theme.bodyBoldFont
                                horizontalAlignment: Text.AlignLeft
                            }

                            StyledTextLabel {
                                width: parent.width
                                text: change.modelData.where
                                horizontalAlignment: Text.AlignLeft
                                wrapMode: Text.Wrap
                            }
                        }
                    }

                    FlatButton {
                        navigation.panel: changesNavigation
                        navigation.row: change.index
                        navigation.column: 1
                        icon: IconCode.DELETE_TANK
                        accessible.name: "Remove " + change.modelData.language + ", " + change.modelData.where
                        transparent: true
                        onClicked: root.keep(root.panel.remove(change.index))
                    }
                }
            }
        }
    }

    // Every language, to pick one

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: root.margin
        visible: root.problem === "" && root.picking !== ""
        spacing: 12

        onVisibleChanged: {
            search.clear();
            if (visible) search.navigation.requestActive();
        }

        StyledTextLabel {
            Layout.fillWidth: true
            text: root.picking === "song" ? "Song’s language"
                                          : "Sing in: " + (root.view && root.view.selected ? root.view.selected.title : "")
            font: ui.theme.largeBodyBoldFont
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
        }

        NavigationPanel {
            id: pickerNavigation
            name: "Languages"
            section: section
            order: 5
            direction: NavigationPanel.Vertical
        }

        SearchField {
            id: search
            Layout.fillWidth: true
            hint: "Search languages"
            navigation.panel: pickerNavigation
            navigation.row: 0
        }

        StyledListView {
            id: languages
            Layout.fillWidth: true
            Layout.fillHeight: true
            model: root.picking !== "" ? Rules.ScoreSinger.searchLanguages(search.searchText) : []
            clip: true

            delegate: ListItemBlank {
                id: language
                required property var modelData
                required property int index
                height: 32
                navigation.panel: pickerNavigation
                navigation.row: index + 1
                navigation.accessible.name: modelData.name
                navigation.onActiveChanged: if (navigation.active) scrollIntoView()
                onClicked: root.pick(modelData.language)

                StyledTextLabel {
                    anchors.fill: parent
                    anchors.leftMargin: 8
                    text: language.modelData.name
                    horizontalAlignment: Text.AlignLeft
                }
            }
        }

        FlatButton {
            Layout.alignment: Qt.AlignRight
            navigation.panel: pickerNavigation
            navigation.row: 1000
            text: "Cancel"
            onClicked: root.stopPicking()
        }
    }

    /// Some choices of which one holds; a single one is only said.
    component Choices: ColumnLayout {
        id: list
        property var choices: []
        property string current: ""
        property var navigationPanel: null
        property int firstRow: 0
        signal chosen(string value)
        visible: choices.length > 0
        spacing: 6

        Repeater {
            model: list.choices

            RoundedRadioButton {
                required property var modelData
                required property int index
                visible: list.choices.length > 1
                navigation.panel: list.navigationPanel
                navigation.row: list.firstRow + index
                navigation.column: 0
                text: modelData.label
                checked: modelData.value === list.current
                onToggled: list.chosen(modelData.value)
            }
        }

        StyledTextLabel {
            visible: list.choices.length === 1
            text: list.choices.length ? list.choices[0].label : ""
        }
    }
}
