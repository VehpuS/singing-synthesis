.pragma library
// SPDX-License-Identifier: GPL-3.0-only
//
// What the add-on's files share to read the open score.

/// A score's parts can have tabs of their own, with only their music.
function isPartScore(score) {
    var excerpts = score.excerpts;
    for (var i = 0; i < excerpts.length; i++) {
        if (excerpts[i].partScore && excerpts[i].partScore.is(score)) return true;
    }
    return false;
}

function nameOf(part) {
    return plain(part.longName || part.partName);
}

/// The open Lyrics languages panel's last sign of life, and whether it is asked to come to the front: one is enough.
var panel = { seenAt: 0, isWanted: false };

function isPanelOpen() {
    return Date.now() - panel.seenAt < 1500;
}

/// A bar's number as printed, and 0 for a pickup bar, as in the score's MusicXML export and so in the app. (`no` counts
/// from 0, whatever the API's documentation says, and has the bar's offset in it.)
function numberOf(measure) {
    return String(measure.no + (measure.irregular && !measure.prevMeasure ? 0 : 1));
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
