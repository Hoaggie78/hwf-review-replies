# Review Reply Helper helper for Claude and ChatGPT

A free AI helper that walks you through setting up Review Reply Helper one step at a time, fixes errors, and helps with the job itself. Use whichever AI you already have.

## Claude (claude.ai, any plan that has Skills)

1. Download **[review-replies-claude-skill.zip](../dist/review-replies-claude-skill.zip)** (click it, then the **Download raw file** button).
2. In Claude, open **Settings → Capabilities**, find **Skills**, click **Upload skill**, and pick the zip.
3. Start a chat and say: *"Write replies to these reviews."*

Claude uses the skill on its own whenever you mention Review Reply Helper.

## ChatGPT (a custom GPT you make in 2 minutes)

You need a ChatGPT plan that can create GPTs.

1. Go to **[chatgpt.com/gpts/editor](https://chatgpt.com/gpts/editor)** and click **Configure**.
2. Fill in:
   - **Name:** Review Reply Helper helper
   - **Description:** Drafts replies to Google, Yelp and Tripadvisor reviews in your voice. You post them yourself.
   - **Instructions:** open **[instructions.md](chatgpt/instructions.md)**, click **Copy raw file**, and paste.
   - **Conversation starters:**
     - Write replies to these reviews
     - How do I answer this 1-star review?
     - Help me set up the Review Reply Helper sheet
     - This review looks fake, what do I do?
   - **Knowledge:** upload this repo's [README.md](../README.md) (download it first).
   - **Capabilities:** none needed. Leave web search and image generation off.
3. Click **Create**. Choose **Only me** or **Anyone with the link**.

## What the helper will and won't do

- It walks you through each step and waits for you.
- It reads error messages and tells you the fix.
- It never asks for passwords or access tokens. If you paste one, it tells you to replace it.
- It doesn't give legal or tax advice.
