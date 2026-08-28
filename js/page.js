// Wiring the page: build the recipe, run it, run the attacks, redraw.
//
// Everything recomputes on every change. The whole point is that you move
// something and see the verdict move with it, so there is no apply button
// and nothing to press.

(function () {
    "use strict";

    var STAGE_ORDER = ["substitute", "caesar", "xor", "shuffle", "chain"];
    var DEFAULT_KEYS = {
        substitute: "table",
        caesar: "13",
        xor: "secret",
        shuffle: "mix",
        chain: "start",
    };

    var recipeList = document.getElementById("recipe");
    var plain = document.getElementById("plain");
    var blockSize = document.getElementById("blockSize");
    var cipherText = document.getElementById("cipherText");
    var roundTrip = document.getElementById("roundTrip");
    var findings = document.getElementById("findings");

    var rows = STAGE_ORDER.map(function (name) {
        return { stage: name, on: name === "substitute", key: DEFAULT_KEYS[name] };
    });

    drawRecipe();
    plain.addEventListener("input", run);
    blockSize.addEventListener("change", run);
    run();

    function drawRecipe() {
        recipeList.textContent = "";
        rows.forEach(function (row, index) {
            var stage = Unpick.stages[row.stage];
            var li = document.createElement("li");

            var head = document.createElement("div");
            head.className = "stage-head";

            var toggle = document.createElement("label");
            toggle.className = "toggle";
            var box = document.createElement("input");
            box.type = "checkbox";
            box.checked = row.on;
            box.addEventListener("change", function () { row.on = box.checked; run(); });
            toggle.appendChild(box);
            toggle.appendChild(document.createTextNode(" " + stage.title));
            head.appendChild(toggle);

            var moves = document.createElement("span");
            moves.className = "moves";
            moves.appendChild(mover("↑", index, -1));
            moves.appendChild(mover("↓", index, 1));
            head.appendChild(moves);

            li.appendChild(head);

            var blurb = document.createElement("p");
            blurb.className = "hint";
            blurb.textContent = stage.blurb;
            li.appendChild(blurb);

            var key = document.createElement("input");
            key.type = "text";
            key.value = row.key;
            key.setAttribute("aria-label", "key for " + stage.title);
            key.addEventListener("input", function () { row.key = key.value; run(); });
            li.appendChild(key);

            if (!row.on) li.className = "off";
            recipeList.appendChild(li);
        });
    }

    function mover(glyph, index, by) {
        var button = document.createElement("button");
        button.type = "button";
        button.textContent = glyph;
        button.disabled = index + by < 0 || index + by >= rows.length;
        button.addEventListener("click", function () {
            var held = rows[index];
            rows[index] = rows[index + by];
            rows[index + by] = held;
            drawRecipe();
            run();
        });
        return button;
    }

    function run() {
        var size = parseInt(blockSize.value, 10) || 16;
        var recipe = rows.filter(function (r) { return r.on; })
                         .map(function (r) { return { stage: r.stage, key: r.key }; });
        var bytes = new TextEncoder().encode(plain.value);

        if (!bytes.length) {
            cipherText.textContent = "";
            findings.textContent = "";
            roundTrip.textContent = "";
            picture(recipe, size);
            return;
        }

        var out = Unpick.encrypt(bytes, recipe, size);
        cipherText.textContent = hex(out);

        // Shown every time, because a cipher that cannot be undone is not a
        // cipher and it would otherwise be easy to miss.
        var back = Unpick.decrypt(out, recipe, size);
        var whole = back.length === bytes.length && back.every(function (b, i) { return b === bytes[i]; });
        roundTrip.textContent = whole
            ? "It undoes cleanly."
            : "It does not undo cleanly, so this recipe destroys the message.";
        roundTrip.className = whole ? "hint" : "hint bad";

        report(out, size, function (b) { return Unpick.decrypt(b, recipe, size); }, recipe.length);
        picture(recipe, size);
    }

    function report(out, size, undo, stages) {
        findings.textContent = "";

        if (!stages) {
            findings.appendChild(note("Nothing is switched on, so this is your message in the clear.", true));
            return;
        }

        var all = [
            Unpick.attacks.coincidence(out),
            Unpick.attacks.frequency(out),
            Unpick.attacks.repeats(out, size),
            Unpick.attacks.keyLength(out),
            Unpick.attacks.malleability(out, undo),
        ];

        var leaking = 0;
        all.forEach(function (found) {
            if (!found.name) return;
            if (found.leaks) leaking += 1;

            var card = document.createElement("div");
            card.className = found.leaks ? "finding leaks" : "finding";

            var head = document.createElement("div");
            head.className = "finding-head";
            var name = document.createElement("strong");
            name.textContent = found.name;
            var value = document.createElement("span");
            value.className = "value";
            value.textContent = found.value;
            head.appendChild(name);
            head.appendChild(value);
            card.appendChild(head);

            var says = document.createElement("p");
            says.textContent = found.says;
            card.appendChild(says);

            if (found.detail) {
                var detail = document.createElement("p");
                detail.className = "hint";
                detail.textContent = found.detail;
                card.appendChild(detail);
            }
            findings.appendChild(card);
        });

        findings.insertBefore(note(
            leaking === 0
                ? "Nothing here caught it. That is not the same as it being safe: these are "
                + "the five oldest attacks there are, and a cipher worth using has survived "
                + "years of far better ones."
                : leaking + (leaking === 1 ? " attack found something." : " attacks found something."),
            leaking === 0
        ), findings.firstChild);
    }

    function note(words, calm) {
        var p = document.createElement("p");
        p.className = calm ? "verdict" : "verdict bad";
        p.textContent = words;
        return p;
    }

    // The picture test. The image is drawn here rather than loaded, so the
    // page still needs nothing from anywhere.
    function picture(recipe, size) {
        var before = document.getElementById("before");
        var after = document.getElementById("after");
        var wide = before.width, high = before.height;

        var pen = before.getContext("2d");
        pen.fillStyle = "#f2f2ef";
        pen.fillRect(0, 0, wide, high);
        pen.fillStyle = "#1b3a2f";
        pen.beginPath();
        pen.arc(110, 80, 46, 0, Math.PI * 2);
        pen.fill();
        pen.fillRect(64, 118, 92, 78);
        pen.fillStyle = "#f2f2ef";
        pen.beginPath();
        pen.ellipse(110, 150, 30, 42, 0, 0, Math.PI * 2);
        pen.fill();
        pen.fillStyle = "#c8892b";
        pen.beginPath();
        pen.moveTo(110, 84); pen.lineTo(128, 96); pen.lineTo(110, 104);
        pen.closePath(); pen.fill();
        pen.fillStyle = "#f2f2ef";
        pen.beginPath();
        pen.arc(96, 72, 7, 0, Math.PI * 2);
        pen.arc(124, 72, 7, 0, Math.PI * 2);
        pen.fill();

        var image = pen.getImageData(0, 0, wide, high);
        var pixels = image.data;

        // Only the colour channels go through the cipher. Leaving the alpha
        // alone keeps every pixel visible, so what you see is the cipher and
        // not a hole punched in the picture.
        var colours = new Uint8Array(wide * high * 3);
        for (var i = 0, j = 0; i < pixels.length; i += 4, j += 3) {
            colours[j] = pixels[i];
            colours[j + 1] = pixels[i + 1];
            colours[j + 2] = pixels[i + 2];
        }

        var scrambled = recipe.length ? Unpick.encrypt(colours, recipe, size) : colours;

        var out = after.getContext("2d").createImageData(wide, high);
        for (var p = 0, q = 0; p < out.data.length; p += 4, q += 3) {
            out.data[p] = scrambled[q];
            out.data[p + 1] = scrambled[q + 1];
            out.data[p + 2] = scrambled[q + 2];
            out.data[p + 3] = 255;
        }
        after.getContext("2d").putImageData(out, 0, 0);
    }

    function hex(bytes) {
        var out = [];
        var limit = Math.min(bytes.length, 512);
        for (var i = 0; i < limit; i += 1) {
            out.push(bytes[i].toString(16).padStart(2, "0"));
        }
        return out.join(" ") + (bytes.length > limit ? " ..." : "");
    }
})();
