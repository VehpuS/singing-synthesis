// What Qt's JavaScript lacks of what the bundled code uses.
const add = (prototype, name, value) => {
    if (!prototype[name]) Object.defineProperty(prototype, name, { value, writable: true, configurable: true });
};
add(Array.prototype, "flatMap", function (makeItems) {
    return this.reduce((all, item, i) => all.concat(makeItems(item, i, this)), []);
});
add(Array.prototype, "flat", function () {
    return this.reduce((all, item) => all.concat(item), []);
});
add(Object, "fromEntries", (entries) => {
    const object = {};
    for (const [key, value] of entries) object[key] = value;
    return object;
});
add(String.prototype, "matchAll", function (pattern) {
    const matches = [];
    const search = new RegExp(pattern.source, pattern.flags);
    for (let match = search.exec(this); match; match = search.exec(this)) {
        matches.push(match);
        if (!match[0]) search.lastIndex++;
    }
    return matches;
});
