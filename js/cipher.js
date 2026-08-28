// The pieces you build a cipher out of.
//
// Each stage takes bytes and a key and gives bytes back. Stack them in any
// order and you have a cipher of your own. None of them is secure on its
// own and stacking them does not make them secure either, which is the
// thing this whole program exists to show you rather than tell you.
//
// They are all reversible, because a cipher you cannot undo is a shredder.

(function (root) {
    "use strict";

    // Turns a key of any length into a repeatable stream of numbers.
    // Deliberately simple: a real cipher would use something far better,
    // and part of the lesson is watching what a simple one gives away.
    function keyStream(key, length) {
        var seed = 2166136261;
        for (var i = 0; i < key.length; i += 1) {
            seed ^= key.charCodeAt(i);
            seed = Math.imul(seed, 16777619) >>> 0;
        }
        var out = new Uint8Array(length);
        for (var n = 0; n < length; n += 1) {
            seed ^= seed << 13; seed >>>= 0;
            seed ^= seed >> 17;
            seed ^= seed << 5; seed >>>= 0;
            out[n] = seed & 0xff;
        }
        return out;
    }

    // A keyed permutation of all 256 byte values, shuffled with the stream
    // so the same key always gives the same table.
    function table(key) {
        var order = new Uint8Array(256);
        for (var i = 0; i < 256; i += 1) order[i] = i;
        var stream = keyStream(key + "/table", 256);
        for (var n = 255; n > 0; n -= 1) {
            var swap = stream[n] % (n + 1);
            var held = order[n];
            order[n] = order[swap];
            order[swap] = held;
        }
        return order;
    }

    function invert(order) {
        var back = new Uint8Array(256);
        for (var i = 0; i < 256; i += 1) back[order[i]] = i;
        return back;
    }

    var STAGES = {
        caesar: {
            title: "Shift every byte",
            blurb: "Adds the same number to every byte. The oldest idea there is.",
            forward: function (bytes, key) {
                var by = keyStream(key, 1)[0];
                return bytes.map(function (b) { return (b + by) & 0xff; });
            },
            backward: function (bytes, key) {
                var by = keyStream(key, 1)[0];
                return bytes.map(function (b) { return (b - by) & 0xff; });
            },
        },

        substitute: {
            title: "Swap each byte for another",
            blurb: "One fixed table, the same swap everywhere. Every A becomes the same letter.",
            forward: function (bytes, key) {
                var order = table(key);
                return bytes.map(function (b) { return order[b]; });
            },
            backward: function (bytes, key) {
                var back = invert(table(key));
                return bytes.map(function (b) { return back[b]; });
            },
        },

        xor: {
            title: "XOR with a repeating key",
            blurb: "The key runs out and starts again, which is exactly the problem.",
            forward: function (bytes, key) {
                var k = keyStream(key, Math.max(1, key.length));
                return bytes.map(function (b, i) { return b ^ k[i % k.length]; });
            },
            backward: function (bytes, key) {
                return STAGES.xor.forward(bytes, key);
            },
        },

        shuffle: {
            title: "Shuffle positions in each block",
            blurb: "Moves the bytes around without changing any of them.",
            forward: function (bytes, key, size) {
                return reorder(bytes, key, size, false);
            },
            backward: function (bytes, key, size) {
                return reorder(bytes, key, size, true);
            },
        },

        chain: {
            title: "Chain each block into the next",
            blurb: "Every block is mixed with the one before it, so the same block twice looks different.",
            forward: function (bytes, key, size) {
                var out = new Uint8Array(bytes.length);
                var previous = keyStream(key + "/chain", size);
                for (var at = 0; at < bytes.length; at += size) {
                    var block = new Uint8Array(size);
                    for (var i = 0; i < size; i += 1) {
                        block[i] = (bytes[at + i] || 0) ^ previous[i];
                    }
                    out.set(block.subarray(0, Math.min(size, bytes.length - at)), at);
                    previous = block;
                }
                return out;
            },
            backward: function (bytes, key, size) {
                var out = new Uint8Array(bytes.length);
                var previous = keyStream(key + "/chain", size);
                for (var at = 0; at < bytes.length; at += size) {
                    var block = new Uint8Array(size);
                    for (var i = 0; i < size; i += 1) block[i] = bytes[at + i] || 0;
                    for (var j = 0; j < size && at + j < bytes.length; j += 1) {
                        out[at + j] = block[j] ^ previous[j];
                    }
                    previous = block;
                }
                return out;
            },
        },
    };

    function reorder(bytes, key, size, undo) {
        var order = new Uint8Array(size);
        for (var i = 0; i < size; i += 1) order[i] = i;
        var stream = keyStream(key + "/shuffle", size);
        for (var n = size - 1; n > 0; n -= 1) {
            var swap = stream[n] % (n + 1);
            var held = order[n];
            order[n] = order[swap];
            order[swap] = held;
        }

        var out = new Uint8Array(bytes.length);
        for (var at = 0; at < bytes.length; at += size) {
            var remaining = Math.min(size, bytes.length - at);
            var local = order;

            // A last block shorter than the rest needs its own order.
            // Taking the full one and dropping the positions that are not
            // there leaves a permutation of exactly what is there, so the
            // short block still undoes cleanly. Skipping those positions
            // instead, which is what this did first, quietly dropped the
            // bytes that landed on them.
            if (remaining < size) {
                local = [];
                for (var f = 0; f < size; f += 1) {
                    if (order[f] < remaining) local.push(order[f]);
                }
            }

            for (var j = 0; j < remaining; j += 1) {
                if (undo) out[at + j] = bytes[at + local[j]];
                else out[at + local[j]] = bytes[at + j];
            }
        }
        return out;
    }

    // Runs a recipe: a list of {stage, key} in order.
    function encrypt(bytes, recipe, size) {
        var out = bytes;
        for (var i = 0; i < recipe.length; i += 1) {
            var step = STAGES[recipe[i].stage];
            if (step) out = step.forward(out, recipe[i].key, size || 16);
        }
        return out;
    }

    function decrypt(bytes, recipe, size) {
        var out = bytes;
        for (var i = recipe.length - 1; i >= 0; i -= 1) {
            var step = STAGES[recipe[i].stage];
            if (step) out = step.backward(out, recipe[i].key, size || 16);
        }
        return out;
    }

    root.Unpick = root.Unpick || {};
    root.Unpick.stages = STAGES;
    root.Unpick.encrypt = encrypt;
    root.Unpick.decrypt = decrypt;
    root.Unpick.keyStream = keyStream;
})(typeof globalThis !== "undefined" ? globalThis : this);
