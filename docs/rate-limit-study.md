# Rate Limit Study

## Official OpenRouter free-tier limits

- Free models are documented at **20 requests per minute**.
- Free accounts start at **50 free-model requests per day**.
- Accounts that have purchased at least **$10 in credits** are documented at **1000 free-model requests per day**.
- Failed requests still count toward the daily limit.

Source: [OpenRouter rate limits](https://openrouter.ai/docs/api-reference/limits)

## mRoute live sweep

Date: **March 27, 2026**

Method:

- 27 currently free OpenRouter models
- 2 prompts per model
- prompt 1: arithmetic / exact-answer check
- prompt 2: small JavaScript code generation check

Outcome summary:

- 2 models passed both prompts
- 2 models partially passed but timed out on one prompt
- 3 models were blocked by privacy / guardrail restrictions
- 12 models failed under free-tier throttling
- 8 models returned provider-side errors

Interpretation:

- mRoute can reliably discover and route free models.
- The upstream free-model pool is volatile and should be treated as a moving target.
- Product messaging should promise discovery, routing, fallback, and transparency, not guaranteed success for every free model at every moment.
