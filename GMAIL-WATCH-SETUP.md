# Powers Assets — selective Gmail reply alerts (free)

This is the no-subscription approach used by Prospect Desk 1.1. It does not connect the PWA directly to your Gmail inbox or read message content. It asks Gmail to filter messages from specific sender addresses and lets Gmail's Android app deliver notifications for one custom label.

## A. Select only the senders you care about

1. Open Prospect Desk and go to **Email** / **Targeted email alerts**.
2. Tick only the contact(s) you want to monitor.
3. The app pre-fills the sender address from the contact's saved email. If the automatic reply or human response comes from a different address, replace **Reply sender address to watch** with the actual From address shown in Gmail.
4. Select **Copy Gmail filter query**.

The generated query uses Gmail's OR syntax, for example:

```text
{from:contact-a@example.com from:contact-b@example.com}
```

Gmail documents `OR` and `{ }` as ways to match one or more search criteria: https://support.google.com/mail/answer/7190.

## B. Create the Gmail filter

Gmail's official filter instructions are written for the Gmail website: https://support.google.com/mail/answer/6579.

1. Open Gmail in a desktop browser. On a phone, Chrome's **Desktop site** may work, but the desktop experience is easier.
2. Paste the copied query into Gmail's search bar and run the search.
3. Open the search options and choose **Create filter**.
4. Select **Apply the label** and create or choose a label named `PA Prospect Replies`.
5. To separate these messages from ordinary inbox notifications, also select **Skip the Inbox (Archive it)**. The messages will be available under the label instead of the regular Inbox.
6. Leave **Also apply filter to matching conversations** unchecked unless you deliberately want to label older messages too.
7. Create the filter.

Important: the filter matches the addresses in the `From` field. If a person replies from a different mailbox, add that new sender address to the Prospect Desk watchlist and update the Gmail filter.

## C. Turn on label notifications on Android

Google's instructions: https://support.google.com/mail/answer/1075549.

1. Open Gmail on Android.
2. Open **Menu → Settings → your Gmail account → Manage labels**.
3. Open `PA Prospect Replies`.
4. Set **Sync messages** to `All` or `Last 30 days`.
5. Turn on **Label notifications**.
6. To make the alerts selective, review the `Inbox` / `Primary` label notification settings and turn those off while leaving `PA Prospect Replies` notifications on. Keep Gmail's Android app notifications enabled at device level.

Gmail's interface and settings can vary slightly by app version and device. Send yourself a test email from one watched address (or ask that person to send a reply) to confirm the behaviour before relying on it.

## What this provides — and what it does not

- Free sender-specific notifications through Gmail.
- No Gmail password stored in Prospect Desk.
- No third-party service reading the inbox.
- The PWA generates the search query and remembers your watchlist.
- The PWA does **not** show email contents or automatically update a prospect when a reply arrives. Record the reply classification in the app after reviewing the Gmail message.

Direct mailbox synchronisation inside the PWA is a separate development stage. It needs Google OAuth and a secure backend. Gmail's `gmail.readonly` OAuth scope is currently classified as restricted, and Gmail API push notifications require Cloud Pub/Sub and a backend notification receiver. Do not paste Google passwords, app passwords, OAuth client secrets or refresh tokens into the static PWA.
