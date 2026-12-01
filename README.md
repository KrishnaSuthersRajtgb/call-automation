# AI Customer Support Voice Agent ("Mia")

Initialized workspace for building the 24/7 beauty & e-commerce voice support agent using **Ultravox**, **n8n**, **Shopify/WooCommerce**, and **Twilio/Exotel**.

## Project Structure

- `.env.example` — Environment variables template (copy to `.env`)
- `ultravox/system-prompt.md` — Copy-paste voice-first system prompt
- `ultravox/agent-config.json` — Ultravox Agent API payload (`hangUp`, `queryCorpus`, `transferToHuman`, `lookupOrder`, `createReturnRequest`)
- `ultravox/voice-faq-template.md` — Clean Voice FAQ document to upload/crawl into Ultravox RAG
- `n8n/lookup-order-workflow.json` — 4-node `POST /lookup-order` workflow (Webhook → Shopify → Code → Respond)
- `n8n/create-return-request-workflow.json` — Return logging webhook workflow
- `n8n/post-call-automation-workflow.json` — `call.ended` webhook → fetch transcript → reaction/sentiment check
- `scripts/init-ultravox.ps1` — PowerShell script to create the Ultravox agent from `.env` and `ultravox/agent-config.json`

## Initialization Checklist

1. **Configure environment**
   ```powershell
   Copy-Item .env.example .env
   ```
   Fill in `ULTRAVOX_API_KEY`, `ULTRAVOX_VOICE_ID`, `ULTRAVOX_CORPUS_ID`, `N8N_WEBHOOK_BASE_URL`, and `HUMAN_HANDOFF_TARGET`.

2. **Create Knowledge Base (RAG)**
   - In [app.ultravox.ai](https://app.ultravox.ai), go to **RAG → New Source** and create a Collection.
   - Upload `ultravox/voice-faq-template.md` (customized with your brand's policies/products) or crawl your FAQ/product pages.
   - Copy the **Corpus ID** into `.env`.

3. **Import n8n Workflows**
   - Import the 3 JSON files from `n8n/` into your n8n instance.
   - Connect your Shopify credentials in `lookup-order-workflow.json` and Google Sheets/WhatsApp/Slack nodes in the return & post-call workflows.
   - Activate the workflows and copy your n8n webhook base URL into `.env`.

4. **Create & Test the Ultravox Agent**
   - Preview the generated payload first:
     ```powershell
     .\scripts\init-ultravox.ps1 -DryRun
     ```
   - Create the agent:
     ```powershell
     .\scripts\init-ultravox.ps1
     ```
   - Save the returned `Agent ID` to `ULTRAVOX_AGENT_ID` in `.env`, then start a browser test call:
     ```powershell
     .\scripts\init-ultravox.ps1 -TestCall
     ```

5. **Connect Telephony & Post-Call Webhook**
   - Connect Twilio, Telnyx, Plivo, Exotel, or SIP in Ultravox.
   - Register the `call.ended` webhook pointing to `<N8N_WEBHOOK_BASE_URL>/ultravox-call-ended`.
