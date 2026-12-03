# Review Reply Helper

**Answer every online review in about 5 minutes a week, in your own voice, without anything posting automatically.**

A free Google Sheet for restaurants, cafés, lodging, shops, salons and trades. Paste in new reviews (or pull them from your Gmail), and it gets a reply ready for each one: either a prompt you paste into ChatGPT or Claude (free), or a finished draft from your own Claude, ChatGPT or Gemini key. Low reviews are flagged **"Call the guest?"**, and every Monday morning you get an email listing what's waiting. **You copy, edit and post every reply yourself.**

*Made by [Hoagie Work Force](https://hoagieworkforce.com), hands-on AI and automation help for small businesses in Humboldt County, California. All reviews in this guide are made up.*

---

## Contents

1. [The problem this fixes](#1-the-problem-this-fixes)
2. [What it does (and doesn't do)](#2-what-it-does-and-doesnt-do)
3. [What you'll see](#3-what-youll-see)
4. [Before you start](#4-before-you-start)
5. [Set it up, step by step](#5-set-it-up-step-by-step)
6. [Every week](#6-every-week)
7. [Using your own AI key (optional)](#7-using-your-own-ai-key-optional)
8. [If something goes wrong](#8-if-something-goes-wrong)
9. [Questions people ask](#9-questions-people-ask)
10. [Safety and privacy](#10-safety-and-privacy)
11. [Ask Claude or ChatGPT for help](#11-ask-claude-or-chatgpt-for-help)
12. [Want it done for you?](#12-want-it-done-for-you)
13. [For builders](#13-for-builders)

---

## 1. The problem this fixes

- **Customers expect a reply.** BrightLocal's 2026 surveys found that 89% of consumers expect business owners to respond to reviews, and 42% are unlikely to use a business that ignores them. **Only 51% of owners reply.** Keeping up "can take time that many business owners just don't have." ([BrightLocal](https://www.brightlocal.com/blog/smb-report-enough-reviews/))
- **Bad reviews go unanswered most.** In an analysis of 229,882 Google reviews, only 9.8% of one-star reviews got a public reply. ([UENI](https://ueni.com/blog/google-review-response-study/))
- Owners know they should reply, but staring at a 1-star review at 10 p.m. is the last thing anyone wants to do. So it doesn't get done.

**Review Reply Helper gets a calm, on-brand reply ready for each review, flags the ones worth a phone call, and reminds you once a week.**

---

## 2. What it does (and doesn't do)

**It does:**

- Keep all your reviews from every site in one **Reviews** tab: date, source, name, stars, text, status (New → Drafted → Replied / Skipped).
- Write a reply for each new review, following your **Tone** notes and **Example** replies:
  - **Free:** a ready-made prompt you paste into ChatGPT or Claude (any plan, even free).
  - **With your own key:** a finished draft from Claude, ChatGPT or Gemini, right in the sheet. It costs well under a cent per reply.
- Follow sensible rules: short, specific, first names only, apologize without arguing, invite unhappy guests to contact you directly, never promise refunds or freebies in public, never make things up.
- Flag reviews at or below 3 stars (you choose) with **Call the guest?**
- Email you every **Monday at 8 a.m.**: reviews waiting for a reply, worst first, with drafts.
- Optionally import review notification emails from a Gmail label.

**It doesn't:**

- **Post anything.** You copy each reply, edit it if you like, and post it on Google, Yelp or wherever. This is on purpose: nothing goes out under your name unchecked.
- Read reviews straight from Google or Yelp. Google's review API needs an approval process, and Yelp doesn't let apps read full reviews. Paste them in, or use Gmail import.
- Remove fake reviews. See [section 9](#9-questions-people-ask).

---

## 3. What you'll see

**Reviews**:

| Date | Source | Reviewer | Stars | Review | Status | Draft reply | Call the guest? |
|---|---|---|---|---|---|---|---|
| 2026-11-30 | Yelp | Tom B. | 2 | Waited 25 minutes for two lattes on a Saturday morning… | Drafted | Sorry about the wait, Tom. A Saturday rush is no excuse for leaving you hanging. Please email hello@example.com or ask for Sam next time so we can make it right. Sam & the café crew | Yes |
| 2026-11-29 | Google | Maya R. | 5 | Best clam chowder on the coast… | Drafted | Thank you, Maya! So glad the chowder and sourdough bowl hit the spot, and that the crew remembered your order. See you soon. Sam & the café crew | |

**The Monday email** lists every review still waiting, worst first, with its draft and a **CALL THE GUEST** flag where it applies.

---

## 4. Before you start

- [ ] **A Google account** (Gmail or Google Workspace).
- [ ] **A computer** for setup. After that, the Monday email works on your phone.
- [ ] *Optional:* ChatGPT or Claude (free plans are fine), or an API key ([section 7](#7-using-your-own-ai-key-optional)).
- [ ] **About 15 minutes.**

No coding. Every step says exactly what to click.

---

## 5. Set it up, step by step

### Step 1: Make the sheet and add the script

1. Go to **[sheets.new](https://sheets.new)** and name it **Review replies**.
2. Click **Extensions → Apps Script**. Click in the code, press **Ctrl+A** (**⌘+A** on a Mac) and delete it.
3. Open **[ReviewReplies.gs](dist/ReviewReplies.gs)**, click **Copy raw file** (two squares, top right), paste it in, and click **Save** (the disk icon).
4. Close that tab and **reload the sheet**. A **Review replies** menu appears next to **Help**.

### Step 2: Turn it on

1. Click **Review replies → Set up (first time)**.
2. **Authorisation required** → **OK** → pick your Google account.
3. **"Google hasn't verified this app"** → **Advanced** → **Go to … (unsafe)**. It's the script you just pasted; see [section 10](#10-safety-and-privacy).
4. Google lists what the script can do, each with a tick box. Tick **Select all**, then click **Continue**.
5. Click **Review replies → Set up (first time)** again. You'll see **Settings, Tone, Examples** and **Reviews** tabs.

### Step 3: Make it sound like you

1. **Settings:** your business name, type, how replies should end ("Sign off as"), and your email for the Monday email.
2. **Tone (cell A3):** a few lines about how you talk. For example: *"Small family café. Friendly, first names. For complaints, say sorry and invite them to email hello@… or ask for Sam. Never offer free food in a public reply."*
3. **Examples:** two or three real replies you were happy with. The AI copies their style.

**Want to see it first?** Click **Review replies → Load sample reviews (demo)**, then **Draft replies for new reviews**.

---

## 6. Every week

1. **Add new reviews** to the Reviews tab: date, source, name, stars, review text. Or use **Import review emails from Gmail** (see [section 9](#9-questions-people-ask)).
2. Click **Review replies → Draft replies for new reviews**.
   - **Free way (AI service = None):** each row gets a prompt in the **Prompt** column. Click the cell, copy it (**Ctrl+C**), paste it into ChatGPT or Claude, and paste the answer into **Draft reply**. Set Status to **Drafted**.
   - **With a key:** the **Draft reply** column fills in by itself.
3. For each review, open it on Google, Yelp and so on, click **Reply**, paste the draft, change anything you like, and post it.
4. Set the row's Status to **Replied**.
5. For any **Call the guest? = Yes** row, reach out privately if you can. That's where most bad reviews get turned around.

Every Monday at 8 a.m., the email lists anything still waiting.

---

## 7. Using your own AI key (optional)

With a key, drafts appear right in the sheet, and the Monday run drafts new reviews before it emails you. Each reply costs well under a cent. You pay the AI company directly; Hoagie Work Force never sees your key or your bill.

1. Make a key:
   - **Claude:** [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) (add a few dollars of credit under Billing).
   - **ChatGPT:** [platform.openai.com/api-keys](https://platform.openai.com/api-keys) (add credit under Billing). A ChatGPT Plus subscription doesn't include API credit.
   - **Gemini:** [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).
2. In **Settings**, set **AI service** to Claude, ChatGPT or Gemini.
3. Click **Review replies → Connect an AI service…** and paste the key. The sheet sends one test review, and shows the reply if it worked.

**Model** (Settings) can stay blank for the default. Claude's default is `claude-opus-5-5`, which gives the best writing. For lower cost, put `claude-haiku-5-5`.

---

## 8. If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| No **Review replies** menu | The sheet wasn't reloaded, or the script wasn't saved. | Reload; check Extensions → Apps Script shows the code. |
| "Google hasn't verified this app" | Normal for your own script. | **Advanced → Go to … (unsafe)**, tick **Select all**, **Continue**. |
| "access was denied" from Google | The tick boxes weren't ticked. | Run **Set up (first time)** again and tick **Select all**. |
| "No reviews yet" | The Reviews tab is empty. | Paste reviews from row 2 down. |
| A row wasn't drafted | Its Status isn't **New**, or it has no text and no stars. | Set Status to New. |
| "Settings says Claude, but no key is connected" | No key yet. | **Connect an AI service…**, or set AI service to **None**. |
| "…refused the key (401)" | Wrong or deleted key. | Make a new key; Connect again. |
| "…says slow down or add credit (429)" | Too fast, or out of credit. | Wait a minute; check billing. |
| "…doesn't know the model" | Typo in Settings → Model. | Clear the Model cell. |
| "…is busy right now" | The AI service is overloaded. | Try again in a few minutes. |
| "…declined to write a reply" | The AI wouldn't answer that review (rare; usually abusive content). | Write that one yourself. |
| No Monday email | No email address, or nothing waiting. | Fill **Weekly email to**. It only sends when reviews are waiting. |
| Imported row looks odd | Every site's emails are different. | Fix the name, stars or text by hand. |

To see what happened on a run: **Extensions → Apps Script → Executions**.

Still stuck? Email **contact@hoagieworkforce.com** or call or text **(707) 502-2302**.

---

## 9. Questions people ask

**Does it cost anything?** No, with AI service = None. With your own key, a few cents a month for most businesses.

**Why doesn't it post the replies for me?** So nothing goes out under your name without you reading it. It takes 10 seconds per review to paste.

**How do I get reviews in faster?** In Gmail, make a label called **Reviews**, then a filter for your review emails. Search `from:(google.com OR yelp.com OR tripadvisor.com) review`, click **Create filter**, then **Apply the label: Reviews**. Then use **Import review emails from Gmail**. Some sites only email "you have a new review" without the text; paste those in by hand.

**A review is fake. What do I do?** Don't argue in public. Post a short, calm reply, then report it: Google Business Profile → Reviews → the review's **⋮** → **Report review**; on Yelp, the review's **Report** link; on Tripadvisor, **Report a problem**. Removal isn't guaranteed.

**Can I reply in Spanish?** Yes. Replies match the review's language.

**Can my manager use it?** Share the sheet with them as **Editor**.

---

## 10. Safety and privacy

- **Your reviews stay in your Google account.** If you use an AI key, the review text and your Tone notes are sent to that AI company to write the draft, and nothing else.
- **Your AI key isn't in the sheet.** It's in the script's private storage. Editors of the sheet can run the script, so share as **Viewer** with anyone who only needs to read.
- **What the script can do** (Google's permission screen): read and write this spreadsheet; connect to the AI service you pick; send your Monday email from your Gmail; read the Gmail label you choose for imports; run on Monday mornings without you there. You can read every line in [`dist/ReviewReplies.gs`](dist/ReviewReplies.gs).
- **Nothing is ever posted** to any review site.

---

## 11. Ask Claude or ChatGPT for help

You don't even need the sheet to start. Add the free **Review Reply helper** to Claude or ChatGPT, paste a review, and get a reply in your voice. It knows how to handle angry, fake and stars-only reviews too. Two-minute instructions: **[ai/README.md](ai/README.md)**.

---

## 12. Want it done for you?

**Hoagie Work Force** can set this up with your real tone and examples, connect your review emails, add a text alert when a bad review comes in, and write a one-page "how we answer reviews" guide for your team.

It's an **HWF-101 "Take a chore off your plate"** job: a fixed price agreed in writing first, with 30 days of free fixes.

**[Book a free session](https://hoagieworkforce.com/#contact)** · call or text **(707) 502-2302** · **contact@hoagieworkforce.com**

---

## 13. For builders

| File | What it does |
|---|---|
| `src/Core.js` | Stars parsing, the prompt (rules + tone + examples, first name only), reply tidying, Gmail notification parsing, the weekly email. Unit-tested. |
| `src/Ai.js` | Request and response shapes for Claude (Messages API, `anthropic-version: 2026-10-21`, `output_config.effort: "low"`, server-side refusal fallback), OpenAI chat completions and Gemini `generateContent`, with plain-English errors. |
| `src/Sheet.js` | The menu, tabs, drafting loop (stops at 4.5 minutes to stay within Apps Script's limit), Gmail import, Monday trigger. |
| `src/Sample.js` | Made-up reviews, tone and examples. |
| `dist/ReviewReplies.gs` | The one file to paste (`npm run bundle`). |
| `ai/` | Claude skill and ChatGPT GPT (`npm run build-ai`). |

```sh
npm test
```

Issues and pull requests are welcome.

## License

[MIT](LICENSE): free for anyone to use, change and share, including in a business.
