// SPDX-License-Identifier: GPL-3.0-only
//
// Starts the add-on that reads the open score (../score-singer/score-singer.qml). MuseScore can run an add-on by itself
// after it opens a score, new ones too. In 4.7 that works only for add-ons of this newer kind, which end at once, while
// only the older kind can go on reading the score. So this one starts that one. The manifest's address begins with
// "action:" because that is how 4.7 looks up an add-on that it runs by itself.
function main() {
    cmd("action://extensions/v1/score-singer/score-singer.qml?action=main");
}
