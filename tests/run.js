// The same tests, run without a browser, for the workflow.
//
// The three files it loads are plain scripts that hang themselves off the
// global object, which is what lets one copy of them serve both a page
// opened by hand and a machine with no screen.
//
// It also does the two checks a browser cannot: that nothing in the project
// reaches outside itself, and that no dependency has crept in. Those are
// promises the README makes, and a promise only a person checks is a
// promise that quietly stops being true.

"use strict";

const { readFileSync, readdirSync, statSync, existsSync } = require("node:fs");
const { join, relative, extname } = require("node:path");

const root = join(__dirname, "..");
let failed = 0;

for (const file of ["js/cipher.js", "js/attacks.js", "tests/tests.js"]) {
    new Function(readFileSync(join(root, file), "utf8"))();
}

for (const item of globalThis.Unpick.tests) {
    try {
        item.fn();
        console.log("ok   " + item.name);
    } catch (error) {
        console.log("FAIL " + item.name + "\n       " + error.message);
        failed += 1;
    }
}

// Things that would make the page fetch from somewhere else. Written in
// pieces so this file does not trip its own search when it scans itself.
const REACHES_OUT = [
    { look: "src=\"http", say: "loads a script or image from another site" },
    { look: "href=\"http", say: "pulls a stylesheet or resource from another site" },
    { look: "@import", say: "imports a stylesheet that may not be local" },
    { look: "url(" + "http", say: "loads something over the network from CSS" },
    { look: "fetch" + "(", say: "makes a network request" },
    { look: "XMLHttp" + "Request", say: "makes a network request" },
    { look: "Web" + "Socket", say: "opens a socket" },
    { look: "navigator." + "sendBeacon", say: "sends data away in the background" },
];

function shipped(dir, found = []) {
    for (const name of readdirSync(dir)) {
        if (name === ".git" || name === "node_modules") continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) shipped(full, found);
        else if ([".html", ".js", ".css"].includes(extname(name))) found.push(full);
    }
    return found;
}

for (const file of shipped(root)) {
    const where = relative(root, file).split("\\").join("/");
    if (where === "tests/run.js") continue;
    const text = readFileSync(file, "utf8");
    for (const rule of REACHES_OUT) {
        if (text.includes(rule.look)) {
            console.log("FAIL nothing reaches outside the page\n"
                + "       " + where + " " + rule.say + " (found " + rule.look + ")");
            failed += 1;
        }
    }
}
if (!failed) console.log("ok   nothing in the project reaches outside the page");

// A package.json here would mean either a dependency or a build, and the
// README promises neither.
if (existsSync(join(root, "package.json"))) {
    console.log("FAIL there are no dependencies\n       package.json exists");
    failed += 1;
} else {
    console.log("ok   there are no dependencies");
}

console.log(failed === 0 ? "\nall passed" : "\n" + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
