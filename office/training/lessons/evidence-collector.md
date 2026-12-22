- Full-page headless screenshots fail when the hero is 100vh: take viewport shots, plus #fragment shots of each section.
- Always test with the mobile menu OPEN: Tab order, Escape, and whether focus escapes behind the menu.
- Check computed styles for components that look "slightly off" (e.g. padding 0 from a reset); give the selector and the computed value as evidence.
- Forms can only be truly submitted on Netlify: say "not tested" rather than "works".
- Take QA screenshots with `node office/app/tools/site-test.js <site> --shots` (true 1440x900 and 375x812 screens, scrolled so reveals run). Tall --window-size captures stretch 100vh heroes and skip reveals: on 2026-12-18 they made a good demo look broken.

- Judge only what the report says. A check is proven when the report names a screenshot or file for it: do not ask for more than that.
- "Form sent, thank-you shown" with a screenshot proves the form was tested. Report forms-untested only when the site has a form and the report never says it was sent.
- Report mobile-untested only when no phone size (375px) is mentioned at all.
- pass-despite-fail needs both: a failure listed AND a PASS/done verdict. "Everything looks good" with no failure listed is vague, not pass-despite-fail.
