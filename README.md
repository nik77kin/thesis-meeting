# Thesis Proposal Meeting

This student-organized calendar runs on GitHub Pages. Use the full invitation from the organizer. The root URL alone cannot open the meeting.

If Pages is unreachable, [download the calendar from GitHub](https://github.com/nik77kin/thesis-meeting/raw/refs/heads/main/SJTU-Meeting.zip). Extract **SJTU-Meeting.html** and open it in a desktop browser. Paste the organizer’s invitation code or full invitation link. The downloaded page needs internet access to sync with the same meeting. No installation or account is required.

1. Open the link. A red **BUSY** block means another professor cannot attend during that half hour.
2. Choose your name and mark every time you cannot attend, including overlaps. Pink crosses show your own marks. Click or drag to edit, or tap a weekday heading to toggle a whole day.
3. Save and confirm, or choose **I’m free all week**. To edit, use the same link and name.
4. **View availability** opens the saved availability by professor and weekday, followed by uninterrupted one-hour options starting every half hour. Results stay provisional until all four people respond. Choosing a time copies the meeting details without making a booking. Download CSV saves a snapshot. Reopen the page for current responses.

The meeting window is January 11–15, 2027 from 09:00 to 18:00 Shanghai time (UTC+8). No sign-up, login, calendar permissions or tracking scripts. All link holders can view and change any response. Share the invitation only within the committee.

## How it works

GitHub Pages serves this directory directly from main. The page includes local fonts and artwork. It uses standard Web Crypto to unlock the encrypted invitation in lib/invitation.js using the URL fragment. Keep the full URL out of public commits, logs, issue reports and screenshots.

[Metered free storage at MantleDB](https://mantledb.sh/) holds four encrypted half-hour masks in one dedicated private namespace. This is the only remote data API. Names and meeting details are never sent to that service. The invitation unlocks access to this single meeting, with no authority over any GitHub repository. Responses are loaded when opening the page, when returning to the tab, and at 20-second intervals while visible. Writes use independent merge-patch fields. The page checks a participant’s saved revision before writing and verifies it afterwards. Simultaneous changes to the same person can still race. Do not rely on this small-group calendar for identity verification or guaranteed long-term retention.

Run the tests with Node 24 or newer using `node --test tests/*.test.mjs`. They use synthetic participants and an in-memory store.

The public index.html bundles the logo, campus art, fonts, styles and scripts in one document. Edit template.html, style.css or the JS sources, then run `node build.mjs` with esbuild 0.28.0 installed and commit the regenerated index.html. Never commit a personal copy with an embedded invitation. Set the query parameter `view=availability` before the invitation fragment to open the report directly.

The bilingual [SJTU wordmark](https://vi.sjtu.edu.cn/index.php/articles/bulletin/13) belongs to Shanghai Jiao Tong University. The gate illustration is AI-generated. DM Sans and Source Serif 4 are distributed with their licenses in the fonts directory.
