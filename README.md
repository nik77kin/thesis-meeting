# Thesis Proposal Meeting

A single-week conflict calendar hosted on GitHub Pages. Use the **complete invitation link** from the organizer. The site root alone has no access to the participant list, title, or saved responses.

1. Choose your name. Mark times you cannot attend by clicking or dragging over 30-minute blocks. Select a weekday heading to toggle the whole day.
2. Save and confirm, or select **I’m free all week** and confirm. Use the same invitation to edit your response.
3. Open **View group times** to see one-hour options. They stay provisional until all four responses are in. Selecting a time copies text, without making a booking.

The page uses Shanghai time (UTC+8), 09:00–18:00, January 11–15, 2027. It requires JavaScript. No account, tracking scripts, calendar permissions, or browser storage are required. Anyone with the invitation can view and update responses. Keep it inside the committee.

## Implementation

GitHub Pages serves the static files on the main branch. An independent Cloudflare D1 service on ChatGPT Sites handles shared storage. The invitation lives in the URL fragment. It is sent in a POST body only to the shared service. Participant details, the invitation code, and proposal file are excluded from this repository. Concurrent saves use per-person version checks.

The bilingual [SJTU wordmark](https://vi.sjtu.edu.cn/index.php/articles/bulletin/13) belongs to Shanghai Jiao Tong University. The gate illustration is AI-generated. DM Sans and Source Serif 4 are distributed with their licenses in the fonts directory. This is a student-organized meeting, independent of the university’s scheduling systems.
