# KitArRai (คิดอะไร) — Architecture, Schemas, Prompts & Implementation Plan

## 1. System Architecture & Data Flow (On-Device vs Cloud Boundary)

```
[ON-DEVICE LAYER (Browser / Mobile PWA Edge)]
  ├── Step 0: Combined Consent & Age Gate (18+) + Optional Low-Stimulation Boundary Check-in
  ├── Step 1: Dual Input (Text + Web Speech API th-TH) + Confidence Scoring
  │     └── Zero Audio Retention (raw chunks wiped immediately)
  ├── Step 2 (Checkpoint 1): Hybrid 2-Layer Safety Gate (Lexicon + Metaphor Disambiguation)
  │     ├── Level 3 (Self/Other Harm) ──► CIRCUIT BREAKER ──► Crisis UI (1323 / 1669 / 191)
  │     ├── Uncertain / Timeout       ──► FAIL-SAFE       ──► Level 2 Limited Mode
  │     └── Level 0 / 1 / 2           ──► Continue
  ├── Step 3: Automatic Thai NER + Regex Pseudonymization ([PERSON_1], [ORG_1], [LOC_1])
  │     └── Mapping Table stored strictly in RAM (zero manual verify pause)
  │
  ├── [Optional Local-Only Path] ──► On-Device CBT 5-Part Template (Zero Cloud Cost)
  │
  ▼ (Only Anonymized Text + Standard/Limited Flag)
[CLOUD LAYER (Express API Gateway · PDPA asia-southeast1 · Zero Data Retention)]
  ├── Quota Guard (LLM 20/day, STT 5/day) + Remote Kill-Switch + Retry/Fallback
  ├── Step 1 Fallback: Ephemeral Audio ──► gemini-3.5-transcribe ──► Immediate Wipe
  └── Step 4: Anonymized Text ──► gemini-4-hydrogen / gemini-3.1-flash-lite (Reflective Mirror + JSON Schema)
  │
  ▼ (Structured CBT JSON)
[ON-DEVICE POST-PROCESSING & VISUALS]
  ├── Step 6 (Checkpoint 2): Output Policy & Clinical Boundary Guardrail
  ├── Local Re-hydration (replaces [PERSON_1] back in RAM for user display only)
  ├── Step 5 Visual 1: Zero-Cost SVG CBT 5-Part Cycle (editable nodes + sliders)
  ├── Step 5 Visual 2 (Checkpoints 3-4): Curated Safe Place / Offline Watercolor Canvas
  │     (Auto-disabled if Safety >= 2 or Low-Stimulation Mode; Skip always available)
  └── Encrypted Local Storage (AES-GCM 256-bit via Web Crypto + IndexedDB Key)
```

---

## 2. Project Folder Structure & Technology Stack

- **Frontend / PWA**: React 19 + TypeScript + Tailwind CSS v4 + `vite-plugin-pwa` (Workbox offline cache)
- **Backend / Gateway**: Node.js + Express (`server.ts`) + `@google/genai` (`gemini-4-hydrogen`, `gemini-3.5-transcribe`)
- **On-Device Security & Privacy**: Web Crypto API (`AES-GCM` 256-bit) + IndexedDB non-extractable keystore, Web Speech API (`th-TH`)
- **Mobile Runtime Path (for native mobile builds)**: ONNX Runtime / CoreML / NNAPI with Sequential Model Orchestrator (Whisper-small-th quantized -> WangchanBERTa-NER -> Safety Classifier, loading/unloading 1 model at a time to stay within mid-range RAM budgets).

---

## 3. JSON Schemas & System Prompts

### CBT 5-Part Extraction Schema
```json
{
  "situation": "string",
  "automatic_thoughts": "string",
  "emotions": [{ "label": "string", "suggested_intensity": 0 }],
  "physical_sensations": "string",
  "behaviors_or_urges": "string",
  "empathic_reflection": "string",
  "broad_emotional_need": "grounding | warmth_rest | release_calm | hope_space",
  "gentle_next_step": "string"
}
```

### Safety Gate Output Schema
```json
{
  "level": "0 | 1 | 2 | 3",
  "checkpoint": "input_raw | llm_output | visual_prompt | visual_output",
  "category": "normal | metaphor_benign | mild_distress | passive_ideation | crisis_self_harm | crisis_other_harm | uncertain_failsafe",
  "confidence": 0.95,
  "failSafeTriggered": false,
  "otherHarmDetected": false,
  "disableImagery": false,
  "limitReflectionDepth": false,
  "triggerCircuitBreaker": false
}
```

### Isolated Visual Prompt Template
- **Keywords Only**: `Soft Watercolor, Warm Pastel, Minimalist Nature, <broad_emotional_need descriptor>`
- **Negative Prompt**: `humans, faces, sharp objects, cliffs, heights, deep water, dark shadows, depressing atmosphere`

---

## 4. Core Implementation Plan (Milestones)

1. **Milestone 1 — MVP Prototype**: Step 0 Age Gate & Unbundled Consent, Dual Voice/Text UI, SVG CBT 5-Part Cycle, Curated Safe Place Gallery, AES-GCM Local Storage.
2. **Milestone 2 — On-Device Safety & De-id**: Hybrid 2-layer Safety Gate (4 checkpoints, metaphor disambiguation, Fail-Safe timeout, Circuit Breaker), Thai NER + Regex Pseudonymization + Editable Preview.
3. **Milestone 3 — Cloud Integration & Red-Teaming**: Express ZDR API proxy (`gemini-4-hydrogen` + `gemini-3.5-transcribe`), quotas, kill-switch, adversarial Thai slang/evasion red-teaming, clinical tone blind review (≥ 95%).
4. **Milestone 4 — Quality Gates & Phased Rollout**: Verify High-Risk Recall ≥ 98%, PII Leakage < 1%, On-Device Latency < 4–6s, telemetry audit, staged rollout.
