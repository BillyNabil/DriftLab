<div align="center">

<img src="docs/mark.svg" alt="" width="60" height="60">

<h1>DriftLab</h1>

<strong>Find the handoff where an AI agent changed a requirement.</strong>

<p>Product Manager → Architect → Developer → QA</p>

<a href="https://github.com/BillyNabil/DriftLab/releases/latest/download/Demo.html"><strong>Download the offline demo</strong></a> &nbsp;·&nbsp; <a href="README.md">Bahasa Indonesia</a> &nbsp;·&nbsp; <a href="docs/PANDUAN.md">Technical guide (ID)</a>

[![Verify](https://github.com/BillyNabil/DriftLab/actions/workflows/verify.yml/badge.svg)](https://github.com/BillyNabil/DriftLab/actions/workflows/verify.yml)
[![MIT](https://img.shields.io/badge/license-MIT-5350df)](LICENSE)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/perbandingan-gelap.png">
  <img src="docs/perbandingan.png" alt="Both paths share the PM response. The Architect drops otomatis in A, while B retains it through QA." width="100%">
</picture>

## How a single word changes a business rule

> Paid orders must not be canceled **automatically**.

The example uses Indonesian. Compare the Product Manager's acceptance criterion with the Architect's output.

```diff
- Blokir pembatalan otomatis untuk pesanan yang sudah dibayar.
+ Blokir pembatalan untuk pesanan yang sudah dibayar.
```

Removing *otomatis* extends the prohibition to manual cancellations. The original brief leaves that case unspecified. Two handoffs later, QA tests a 15-minute cancellation window that never appeared in the brief.

DriftLab lets a reviewer trace that change to the exact sentence, distinguish a new rule from a repeated one, and inspect what QA actually covers.

## Try it in two minutes

1. **[Download Demo.html](https://github.com/BillyNabil/DriftLab/releases/latest/download/Demo.html)** and open it in a modern browser. The interface, example, fonts, and icons are bundled together. No API key, installation, or network connection is needed after download.
2. Select **Lihat input** under Architect A and switch to B. Both agents receive the same PM output. Only B receives the original brief again.
3. Select **Lihat 3 temuan**. Use **Temuan berikutnya** to move between the changed rule, the extra time limit, and the missing QA scenario.
4. Open **Ringkasan** for the comparison. Select **Koreksi status** to revise an assessment and **Ekspor JSON** to export the full audit trail.

<table>
<tr><th>Architect · Changed</th><th>Developer · Added</th><th>QA · Missing</th></tr>
<tr>
<td width="33%" valign="top"><a href="docs/architect.png"><img src="docs/architect.png" alt="Missing qualifier"></a></td>
<td width="33%" valign="top"><a href="docs/developer.png"><img src="docs/developer.png" alt="New time limit"></a></td>
<td width="33%" valign="top"><a href="docs/qa.png"><img src="docs/qa.png" alt="Missing QA coverage"></a></td>
</tr>
</table>

[Results](docs/ringkasan.png) · [Mobile view](docs/mobile.png) · [Demo script in Indonesian](Rancangan-MVP-dan-Demo.md)

## Experimental design

The PM runs once. Each downstream agent starts a fresh conversation with the same role instructions and model settings in both branches. Dotted arrows indicate additional access to the original brief.

```mermaid
flowchart LR
  R[Brief] --> P[Product Manager]
  P --> A[Architect A] --> D[Developer A] --> Q[QA A]
  P --> B[Architect B] --> E[Developer B] --> T[QA B]
  R -.-> B
  R -.-> E
  R -.-> T
  classDef a fill:#eeedff,stroke:#6156e6,color:#30288f
  classDef b fill:#dcf7f1,stroke:#159487,color:#075f59
  class A,D,Q a
  class B,E,T b
```

| Built-in example | A · Previous output only | B · Previous output + brief |
| --- | --- | --- |
| First deviation | Architect | None |
| Unique added rules | 1 | 0 |
| Original rules accurately tested by QA | 0 of 1 | 1 of 1 |

The demo uses a **hand-annotated fixture**. Replaying it creates a new pair with the same evidence. Comparing model performance would require repeated live runs across multiple briefs.

### Evidence and review

- Compare meaning against the brief and locate changes against the previous stage. Track new business rules by ID to avoid counting them again at later stages.
- For live runs, an independent evaluator returns sentence numbers and verbatim quotes. The server verifies each reference against stored text. Unverifiable findings require human review.
- For missing coverage, the reviewer sees the last known reference and the complete current output. Failed and skipped stages are excluded from coverage assessment.
- Reviewers can override a status, record a reason, and restore the initial assessment. PM corrections apply to both paths.

## Run locally

```sh
git clone https://github.com/BillyNabil/DriftLab.git
cd DriftLab
```

| Mode | Start | Persistence |
| --- | --- | --- |
| Offline | Open [Demo.html](Demo.html) | Browser storage |
| Go 1.25 | `go run .` | JSON files in `.data/` |
| Docker Compose | `docker compose up --build` | MySQL with RabbitMQ and Redis |

Both server options use [localhost:8787](http://127.0.0.1:8787). Choose one. DriftLab is a single-user local application without authentication.

### Optional AI runs

Set `DRIFTLAB_API_KEY` on the server. Compose reads `.env`, which you can create from [the example](.env.example). For `go run .`, set environment variables in your shell. Restart the server and choose **Jalankan ulang → Model AI**. A normal pair makes seven generation calls and seven evaluation calls. Provider charges may apply.

The adapter sends JSON requests to `DRIFTLAB_BASE_URL/chat/completions`. Defaults are `https://api.openai.com/v1` and `DRIFTLAB_MODEL=gpt-4o-mini`. Choose a compatible model that accepts JSON object responses and temperature 0. Review exported text before sharing it.

## Architecture

| Code | Role |
| --- | --- |
| [React and TypeScript](web/) | Side-by-side comparison, token highlighting, review forms, and offline playback |
| [Go and Gin](main.go) | Embedded app, API routes, and server configuration |
| [Experiment engine](internal/lab/) | Isolated agent inputs, evaluator, retries after process restart, and evidence validation |
| [Infrastructure](internal/infra/) | MySQL snapshots, RabbitMQ stage jobs, and Redis progress cache |

One Go process coordinates two workers. The PM unlocks both branches. Each branch advances independently. A worker acknowledges its queue message after saving the stage result. On restart, interrupted stages may run again, which can repeat an in-flight model request.

## Development

Use Node.js 24 and Go 1.25. Regenerate `Demo.html` after changing the interface or example.

```sh
npm ci
npm run build
npm test
go test ./...
go vet ./...
```

With a server running, `npm run test:api` creates one demo pair, checks both paths, saves a review, and restores the original judgment. The [CI workflow](.github/workflows/verify.yml) exercises the Compose stack without model credentials.

To suggest an evaluation case, [open an issue](https://github.com/BillyNabil/DriftLab/issues/new) with a synthetic brief, the two sentences being compared, and the expected status. Leave out customer data and credentials.

[MIT license](LICENSE) · [Technical guide in Indonesian](docs/PANDUAN.md) · [Original design](Rancangan-MVP-dan-Demo.md)
