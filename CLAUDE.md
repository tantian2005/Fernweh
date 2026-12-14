# Fernweh

- Reply to the user in Chinese. When a request can be read more than one way, do the likeliest reading and say which one you chose.
- Commit or push only when the user says so (上线, 提交, 推送). After a change, stop and ask.
- Before you hand over a change, `python tools/check.py` and `node tools/smoke-run.js` must pass. Their messages say what to fix.
- `fernweh.html` has lines thousands of characters long. Change it with a short Python script that asserts each old text occurs exactly once.
- Interface copy: plain written wording, not chatty, and no helper text under controls.
- Release: tell the user whether it is patch, minor or major and why, then run `node tools/release.js <level>`. It stops and says what is missing.
- The user's email is private. Never put it in a request to an outside service.
