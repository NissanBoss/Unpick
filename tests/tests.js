// The tests themselves, with no runner around them.
//
// Kept apart from both runners so there is one copy of what is being
// claimed. The browser page and the script the workflow runs each load this
// file and report it their own way, and neither can drift from the other.

(function (root) {
    "use strict";

    var tests = [];
    function test(name, fn) { tests.push({ name: name, fn: fn }); }
    function assert(condition, why) {
        if (!condition) throw new Error(why || "assertion failed");
    }

    var encoder = new TextEncoder();
    function bytes(text) { return encoder.encode(text); }
    function same(a, b) {
        if (a.length !== b.length) return false;
        for (var i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
        return true;
    }

    // Prose, because most of the attacks measure how much language is
    // showing through and random bytes would show none.
    var PLAIN = bytes(
        "the quick brown fox jumps over the lazy dog. ".repeat(30) +
        "we attack at dawn and not before, whatever the weather does. ".repeat(20)
    );

    // Every stage has to survive the round trip at a length that is
    // deliberately not a multiple of the block size. A partial last block is
    // where this kind of code loses bytes, and it did once.
    Object.keys(Unpick.stages).forEach(function (stage) {
        test(stage + ": what goes in comes back out", function () {
            var recipe = [{ stage: stage, key: "hunter2" }];
            var odd = PLAIN.slice(0, 1013);
            assert(same(odd, Unpick.decrypt(Unpick.encrypt(odd, recipe, 16), recipe, 16)),
                "the text did not survive the round trip");
        });
    });

    test("a stack of stages survives the round trip", function () {
        var recipe = [
            { stage: "substitute", key: "one" },
            { stage: "xor", key: "two" },
            { stage: "shuffle", key: "three" },
            { stage: "chain", key: "four" },
        ];
        assert(same(PLAIN, Unpick.decrypt(Unpick.encrypt(PLAIN, recipe, 16), recipe, 16)),
            "the stack did not undo cleanly");
    });

    test("an empty input does not blow up", function () {
        assert(Unpick.encrypt(new Uint8Array(0), [{ stage: "chain", key: "k" }], 16).length === 0);
    });

    test("swapping letters leaves the language showing", function () {
        var out = Unpick.encrypt(PLAIN, [{ stage: "substitute", key: "k" }], 16);
        assert(Unpick.attacks.coincidence(out).leaks,
            "a fixed table should leave the letter clumping intact");
    });

    test("a shift leaves the language showing too", function () {
        var out = Unpick.encrypt(PLAIN, [{ stage: "caesar", key: "k" }], 16);
        assert(Unpick.attacks.coincidence(out).leaks, "shifting is a table by another name");
    });

    test("moving bytes around does not hide the letter counts", function () {
        var out = Unpick.encrypt(PLAIN, [{ stage: "shuffle", key: "k" }], 16);
        assert(Unpick.attacks.coincidence(out).leaks,
            "shuffling changes where letters are, not how many there are");
    });

    test("a repeating key gives its length away", function () {
        var out = Unpick.encrypt(PLAIN, [{ stage: "xor", key: "abcdef" }], 16);
        assert(Unpick.attacks.keyLength(out).leaks,
            "the key length should have been recoverable from the repeats");
    });

    test("blockwise work leaves repeated blocks visible", function () {
        var repetitive = bytes(("A".repeat(16) + "B".repeat(16)).repeat(20));
        var out = Unpick.encrypt(repetitive, [{ stage: "substitute", key: "k" }], 16);
        assert(Unpick.attacks.repeats(out, 16).leaks,
            "identical input blocks should have come out identical");
    });

    test("chaining hides repeats in ordinary repeated text", function () {
        var unit = "the pattern here runs three whole blocks before it comes round again!!";
        var out = Unpick.encrypt(bytes(unit.repeat(12)), [
            { stage: "substitute", key: "k" },
            { stage: "chain", key: "k" },
        ], 16);
        assert(!Unpick.attacks.repeats(out, 16).leaks,
            "chaining should have broken up the repeats in text that repeats normally");
    });

    test("chaining alone still cycles on strictly alternating blocks", function () {
        // Not a bug, and worth pinning down. Each block is the running XOR
        // of everything before it, so two alternating blocks cancel after
        // four and the ciphertext comes round again. Real CBC survives this
        // because there is a block cipher between the chaining steps, and
        // there is none here. Anyone stacking these expecting CBC meets it.
        var alternating = bytes(("A".repeat(16) + "B".repeat(16)).repeat(20));
        var out = Unpick.encrypt(alternating, [
            { stage: "substitute", key: "k" },
            { stage: "chain", key: "k" },
        ], 16);
        assert(Unpick.attacks.repeats(out, 16).leaks,
            "the four block cycle should still be visible");
    });

    test("a xor cipher can be edited without the key", function () {
        var recipe = [{ stage: "xor", key: "abcdef" }];
        var out = Unpick.encrypt(PLAIN, recipe, 16);
        assert(Unpick.attacks.malleability(out, function (b) {
            return Unpick.decrypt(b, recipe, 16);
        }).leaks, "flipping one bit should have moved almost nothing else");
    });

    test("chaining spreads a single flipped bit", function () {
        var recipe = [{ stage: "chain", key: "k" }];
        var out = Unpick.encrypt(PLAIN, recipe, 16);
        var found = Unpick.attacks.malleability(out, function (b) {
            return Unpick.decrypt(b, recipe, 16);
        });
        assert(found.value !== "0 of " + PLAIN.length + " bytes moved",
            "a flipped bit should have changed something");
    });

    test("the same key always gives the same result", function () {
        var recipe = [{ stage: "substitute", key: "steady" }];
        assert(same(Unpick.encrypt(PLAIN, recipe, 16), Unpick.encrypt(PLAIN, recipe, 16)),
            "two runs with one key disagreed, so nothing here is reproducible");
    });

    test("a different key gives a different result", function () {
        var a = Unpick.encrypt(PLAIN, [{ stage: "xor", key: "one" }], 16);
        var b = Unpick.encrypt(PLAIN, [{ stage: "xor", key: "two" }], 16);
        assert(!same(a, b), "two keys produced the same ciphertext");
    });

    test("every attack says something a person can read", function () {
        var recipe = [{ stage: "xor", key: "abc" }];
        var out = Unpick.encrypt(PLAIN, recipe, 16);
        var all = [
            Unpick.attacks.coincidence(out),
            Unpick.attacks.frequency(out),
            Unpick.attacks.repeats(out, 16),
            Unpick.attacks.keyLength(out),
            Unpick.attacks.malleability(out, function (b) { return Unpick.decrypt(b, recipe, 16); }),
        ];
        all.forEach(function (found) {
            assert(found.says && found.says.length > 30,
                "an attack gave a number with no explanation: " + JSON.stringify(found));
        });
    });

    root.Unpick = root.Unpick || {};
    root.Unpick.tests = tests;
})(typeof globalThis !== "undefined" ? globalThis : this);
