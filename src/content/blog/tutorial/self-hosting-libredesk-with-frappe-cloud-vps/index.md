---
title: "Self-hosting libredesk with Frappe Cloud VPS"
description: "A feature-rich and open-source helpdesk on a cheap VM, with AI features and offsite backups."
authors: [hussain-nagaria]
tags: [Tutorial, Self-hosting, Frappe Cloud, libredesk]
pubDate: 2026-12-15
image: "./og.jpg"
---

libredesk is an open-source, self-hosted customer support desk in a single binary, built by Abhinav Raut (software engineer at Zerodha). It is a solid and feature-rich alternative to SaaS solutions like Zendesk and Intercom, which charge per-user licensing 🤮

In this tutorial, we will self-host [libredesk](https://github.com/abhinavxd/libredesk) on a $5/mo Frappe Cloud VM and also see how far you can get with such a simple setup.

![libredesk inbox with a conversation open](./libredesk-inbox.png)

It has all the standard features you would expect from helpdesk software, and then some. BTW, it is built with Go and uses very few resources, so it runs smoothly on the cheapest Ubuntu VM on Frappe Cloud. We will even configure offsite backups and AI features!

Let's get started!

## Before we begin

The first step is to create an account on Frappe Cloud. Use [this link](https://dashboard.frappe.io/r/b97f2b75c8?utm_source=bwh-libredesk-blog) to get $20 in free credits, which lets you run this small server free for 4 months 😂

## Creating the VPS

Once signed up, go to the **Servers** tab and click on **New Server**:

![Servers page on Frappe Cloud with the New server button](./fc-new-server.png)

On the new server form:

![New server form on Frappe Cloud](./fc-new-server-form.png)

1. Give your server a name
2. Select "Ubuntu"
3. Select a version of Ubuntu ("26.04")
4. Add an SSH key from your local machine
5. Enable the free public IPv6 address
6. Enable the firewall
7. Select a plan (I went with the smallest available server; choose a bigger plan if you intend to use it with multiple users in production)

Currently, Mumbai is the only available region, with more in the pipeline.

Finally, click **Create server**.

> *Did you know?* The Frappe Cloud platform itself is open source!

## Setup

It will take a few seconds, and your server will be ready for action:

![The new server's overview page with CPU, memory and disk usage](./fc-server-ready.png)

Now go to the **Networking** tab and grab the public IPv6 address:

![Networking tab showing the public IPv6 address](./fc-server-ipv6.png)

Now, I could show you all the commands to run, but let's be honest: I do not do that by hand these days. Here is what I do:

![Prompting a coding agent with the server address and the libredesk installation guide](./agent-prompt.png)

I gave my agent the server address and the [installation guide](https://docs.libredesk.io/getting-started/installation#binary), then let it cook.

In the meantime, I went and pointed a domain (an `AAAA` record for IPv6) to my server, which we will use to access our helpdesk.

The agent got to work. It decided to use Nginx, so I asked it to use Caddy instead:

![The agent's task list: install PostgreSQL, Redis and Caddy, then configure libredesk](./agent-caddy.png)

It was done in a few minutes. Then I asked it to configure the domain and SSL certificate, which is straightforward with Caddy:

![The agent confirming that the domain is live with HTTPS](./agent-domain-ssl.png)

Please change the password it created for you before you proceed (the agent suggested this too, just FYI):

```
./libredesk --set-system-user-password
```

Now we can open `libredesk.bwh.tech` and log in using the above credentials:

![libredesk admin settings after the first login](./libredesk-settings.png)

You can start by connecting your inbox:

![Choosing a channel for a new inbox: Email, Live Chat or WhatsApp](./libredesk-connect-inbox.png)

Then invite agents.

At this point, feel free to explore other features like automation rules, role permissions, macros, etc. libredesk also gives you a REST API and webhooks:

![Creating a new webhook in libredesk](./libredesk-api-webhooks.png)

I found the "Help center" feature to be pretty good and sophisticated:

![Help center settings with a live preview of an article page](./libredesk-help-center.png)

## AI features

Let's go a step further and enable the AI features. I am going to use Frappe Cloud's LLM router for this:

![Creating an API key in Frappe Cloud's LLM section](./fc-llm-router.png)

After creating the API key, click on **How to call**:

![The How to call dialog with the base URL and an example request](./fc-llm-how-to-call.png)

Then head back to libredesk settings and add the credentials:

![libredesk AI provider settings with the model, base URL and API key filled in](./libredesk-ai-settings.png)

Hit **Save** and **Test connection** to check that everything is correct. You can do the same for the embedding model (so the AI agent can index and answer from help articles). Now you can follow [the official guide](https://docs.libredesk.io/configuration/ai) to set up your AI agents.

## Backups

We could do on-device backups, but in production you want offsite backups, which usually means object storage like S3.

*Why, you ask?*

![Meme: "Server has crashed. Where is the backup?" "On the server."](./backup-meme.png)

We (my *agent* and I) are going to use Frappe Cloud's Object Storage feature for this. Look for **Object Storage** in the sidebar and create a new bucket:

![Creating a bucket called libredesk-backups in Frappe Cloud Object Storage](./fc-object-storage.png)

You will then be shown your credentials. Copy them as a `.env` file into the folder your agent is working in (DO NOT paste them in the chat).

Then ask your agent to set up an offsite backup cron job with a **retention policy**, like keeping the last 4 backups, or something more involved that keeps historical backups, like one for every week and month.

## Ready for production?

It depends. I did some benchmarking to see how far you can get with a 1 GB RAM / 12 GB disk server. One big improvement you can make is to store user-uploaded files in object storage too (libredesk supports this out of the box). Just create another bucket for it.

If you do that, you can **push** the server to store ~400k tickets (~2.7M replies). Again, you would want to stop well before that because of RAM constraints. It can comfortably handle **75k–100k tickets (450k–600k replies)** with snappy search (~2–3 years at 100 tickets/day), and up to **~300k–450k tickets** on disk if slower cold full-text searches are acceptable.

If you want to use the AI features, embeddings are loaded into RAM too, so they compete with Postgres for resources, and you will have to upgrade.

As for how many agents (support people) it can serve, here is what my agent measured:

![Load test results: throughput, latency and RAM usage at different concurrency levels](./agent-load-test.png)

According to Gemini Neon:

> For typical helpdesk usage (intermittent clicks, inbox polling, live chat), this 1 vCPU / 956 MiB instance can comfortably serve **~15–30 concurrent agents** and light-to-moderate live chat traffic (~2,200 authenticated API req/min ceiling), provided RAM safety nets (1–2 GB swap) are added.

This was just me exploring how far we can push it :)

I was surprised to see that such a small server can get you started and keep you going.

## Want more?

Want a more powerful helpdesk software that is still *open source*? Give [Frappe Helpdesk](https://dashboard.frappe.io/r/b97f2b75c8?product=helpdesk&utm_source=bwh-libredesk-blog) a try too. Frappe Helpdesk additionally brings in:

* A dedicated customer portal, where customers can raise and manage their tickets
* Native voice calling integration for Twilio and Exotel
* Custom buttons and scripts directly on the ticket page, to run arbitrary logic, call external apps, or create related documents

It isn't a single binary like libredesk, but it is totally worth the extra resources IMO. Frappe Cloud has first-class support for running Helpdesk, plus you get a product warranty directly from Frappe themselves.

It does not have a live chat feature (yet), but with the power of [Frappe Framework](https://frappe.io/framework), you can easily build one.

## Conclusion

Open source is the future, and the future is here. Why vibe code a half-assed ticketing portal when you can get a solid one for free and run it cheaply on a server you fully control (SSH access, firewall, etc.)? If you still need more control, you can always build on top of these battle-tested ones.

BTW Frappe Cloud's MCP Server is coming soon, then we don't have to configure VMs or storage buckets manually!
