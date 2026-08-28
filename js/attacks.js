// The attacks, and what each one means in plain words.
//
// None of these is clever. They are the first things anybody reaches for,
// they are a century old between them, and the point of putting them here
// is that a cipher which falls to the first thing anybody reaches for is
// not a cipher. Each one gives back a number and a sentence, because a
// number on its own tells you nothing about whether you should worry.

(function (root) {
    "use strict";

    // Two letters picked at random from English land on the same letter
    // about this often. Flat random text lands on 1/256.
    var ENGLISH_IC = 0.065;
    var FLAT_IC = 1 / 256;

    // How often two bytes drawn from the text are the same byte.
    //
    // Swapping every A for a Q does not change how often two letters match,
    // so this sees straight through any fixed table no matter how the table
    // was chosen. It is the reason substitution alone has been broken for
    // as long as it has existed.
    function coincidence(bytes) {
        if (bytes.length < 2) return blank("There is not enough text to measure anything.");
        var counts = new Array(256).fill(0);
        for (var i = 0; i < bytes.length; i += 1) counts[bytes[i]] += 1;

        var total = 0;
        for (var b = 0; b < 256; b += 1) total += counts[b] * (counts[b] - 1);
        var ic = total / (bytes.length * (bytes.length - 1));

        var leaks = ic > FLAT_IC * 2.5;
        return {
            name: "Index of coincidence",
            value: ic.toFixed(4),
            leaks: leaks,
            says: leaks
                ? "The letters clump the way a language does. Something in here maps "
                + "each input to one fixed output, so the shape of the writing survived "
                + "the encryption and can be read off it."
                : "As flat as random noise. Nothing to read off the letter counts alone.",
            detail: "Flat noise sits near " + FLAT_IC.toFixed(4)
                  + ", plain English near " + ENGLISH_IC.toFixed(3) + ".",
        };
    }

    // The gap between the commonest byte and an even spread.
    function frequency(bytes) {
        if (!bytes.length) return blank("There is nothing to count.");
        var counts = new Array(256).fill(0);
        for (var i = 0; i < bytes.length; i += 1) counts[bytes[i]] += 1;

        var top = 0, topByte = 0;
        for (var b = 0; b < 256; b += 1) {
            if (counts[b] > top) { top = counts[b]; topByte = b; }
        }
        var share = top / bytes.length;
        var even = 1 / 256;
        var leaks = share > even * 4;

        return {
            name: "Commonest byte",
            value: (share * 100).toFixed(1) + "%",
            leaks: leaks,
            says: leaks
                ? "One value takes up far more of the output than its share. In English "
                + "that is usually the space or the letter e, and knowing which is often "
                + "enough to start pulling the rest apart."
                : "No value stands out. The output is spread evenly.",
            detail: "Byte " + topByte + " appears " + top + " times out of " + bytes.length
                  + ". An even spread would be " + (even * 100).toFixed(1) + "%.",
            counts: counts,
        };
    }

    // Identical blocks in, identical blocks out.
    //
    // This is the one you can see rather than measure. A cipher that does
    // each block on its own leaves a picture of the input in the output,
    // which is why an encrypted image can still be recognisable.
    function repeats(bytes, size) {
        size = size || 16;
        if (bytes.length < size * 2) return blank("There is not enough here to find repeats.");

        var seen = Object.create(null);
        var repeated = 0, blocks = 0;
        for (var at = 0; at + size <= bytes.length; at += size) {
            var key = Array.prototype.join.call(bytes.subarray(at, at + size), ",");
            blocks += 1;
            if (seen[key]) repeated += 1;
            seen[key] = true;
        }

        return {
            name: "Repeated blocks",
            value: repeated + " of " + blocks,
            leaks: repeated > 0,
            says: repeated > 0
                ? "The same block of input came out as the same block of output. Anyone "
                + "looking can see where your text repeats itself without decrypting a "
                + "single byte, which is how an encrypted picture stays recognisable."
                : "No block came out the same twice. Repeats in the input are not visible "
                + "in the output.",
            detail: "Blocks of " + size + " bytes.",
        };
    }

    // Distances between repeats tend to be multiples of the key length.
    function keyLength(bytes) {
        var run = 3;
        if (bytes.length < 40) return blank("There is not enough text to look for a key length.");

        var places = Object.create(null);
        var gaps = [];
        for (var at = 0; at + run <= bytes.length; at += 1) {
            var key = Array.prototype.join.call(bytes.subarray(at, at + run), ",");
            if (places[key] !== undefined) gaps.push(at - places[key]);
            places[key] = at;
        }
        if (gaps.length < 3) {
            return {
                name: "Key length",
                value: "not found",
                leaks: false,
                says: "No run of bytes repeated often enough to line up a key against.",
                detail: gaps.length + " repeated runs found.",
            };
        }

        // The length that divides the most gaps is the likeliest key length.
        var best = 0, bestHits = 0;
        for (var n = 2; n <= 40; n += 1) {
            var hits = 0;
            for (var g = 0; g < gaps.length; g += 1) if (gaps[g] % n === 0) hits += 1;
            if (hits > bestHits) { bestHits = hits; best = n; }
        }
        var confident = bestHits / gaps.length > 0.5 && bestHits >= 3;

        return {
            name: "Key length",
            value: confident ? best + " bytes" : "not found",
            leaks: confident,
            says: confident
                ? "The repeats line up on a spacing of " + best + ". That is almost certainly "
                + "the key length, and once it is known the whole thing splits into " + best
                + " simple puzzles that can be solved one at a time."
                : "The repeats do not line up on any one spacing.",
            detail: bestHits + " of " + gaps.length + " gaps divide by " + best + ".",
        };
    }

    // Change one bit of the ciphertext and see how much plaintext moves.
    //
    // A cipher worth the name scrambles everything when anything changes.
    // If one bit of ciphertext moves one bit of plaintext, somebody who
    // knows what you wrote can edit it without knowing the key.
    function malleability(bytes, undo) {
        if (bytes.length < 8) return blank("There is not enough here to test.");

        var before = undo(bytes);
        var poked = bytes.slice();
        var at = Math.floor(poked.length / 2);
        poked[at] ^= 1;
        var after = undo(poked);

        var moved = 0;
        for (var i = 0; i < before.length; i += 1) if (before[i] !== after[i]) moved += 1;
        var share = moved / Math.max(1, before.length);
        var leaks = share < 0.25;

        return {
            name: "Change one bit",
            value: moved + " of " + before.length + " bytes moved",
            leaks: leaks,
            says: leaks
                ? "Flipping one bit of the output changed almost nothing else. Somebody who "
                + "knows what you wrote can alter it without the key and you would not be "
                + "able to tell, because nothing here proves the message arrived whole."
                : "One bit changed most of the message. Tampering will not go unnoticed by "
                + "anyone who can read the result.",
            detail: "A cipher that hides its structure moves about half the bytes.",
        };
    }

    function blank(why) {
        return { name: "", value: "", leaks: false, says: why, detail: "" };
    }

    root.Unpick = root.Unpick || {};
    root.Unpick.attacks = {
        coincidence: coincidence,
        frequency: frequency,
        repeats: repeats,
        keyLength: keyLength,
        malleability: malleability,
    };
})(typeof globalThis !== "undefined" ? globalThis : this);
