// Showing the results of tests.js on a page.
//
// This knows nothing about what is being tested. It walks the list, calls
// each one, and writes down what happened.

(function () {
    "use strict";

    var results = document.getElementById("results");
    var summary = document.getElementById("summary");
    var passed = 0, failed = 0;

    Unpick.tests.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item.name;
        try {
            item.fn();
            li.className = "pass";
            passed += 1;
        } catch (error) {
            li.className = "fail";
            var why = document.createElement("span");
            why.className = "why";
            why.textContent = error.message;
            li.appendChild(why);
            failed += 1;
        }
        results.appendChild(li);
    });

    summary.textContent = failed === 0
        ? "all " + passed + " passed"
        : passed + " passed, " + failed + " failed";
    summary.className = failed === 0 ? "pass" : "fail";
    document.title = failed === 0
        ? "Unpick tests: all passed"
        : "Unpick tests: " + failed + " failed";
})();
