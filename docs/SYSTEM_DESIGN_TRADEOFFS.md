# 🧠 PlantaFlow — System Design & Technical Trade-Offs (Applied AI)

## 1. RAG vs. Fine-Tuning (Why Hybrid RAG + Live SQL?)
- **Decision:** Hybrid RAG (pgvector + PostgreSQL full-text) + Live SQL Agent instead of Fine-Tuning.
- **Trade-Off:**
  - *Fine-Tuning* bakes static knowledge into weights, is expensive to retrain, and cannot answer real-time questions ("How many pallets are in CAM-6 right now?").
  - *Hybrid RAG + Live SQL* gives 100% up-to-date operational data, verifiable citations for HACCP manuals/recipes, and zero retraining cost.

## 2. Cost vs. Latency vs. Accuracy
- **Decision:** Primary model gemini-4-neon with structured JSON output, low temperature (0.1), and automated AI Evals (12/12 = 100%).
- **Measured Trade-Off:**
  - Heavy inventory queries: ~5,917 tokens (~$0.0023 USD).
  - Standard operational summaries: ~4,507 tokens (~$0.0012 USD).
  - Guardrail / out-of-domain rejections: ~892 tokens (~$0.00035 USD).
- **Optimization lever:** Pre-aggregating SQL views (v_inventario_camaras) reduces prompt size and latency compared to dumping raw tables into context.

## 3. PostgreSQL + pgvector vs. Dedicated Vector DB (Pinecone/Weaviate)
- **Decision:** Single PostgreSQL database with pgvector extension.
- **Trade-Off:** Eliminates distributed sync complexity, reduces infrastructure cost to zero extra services, and allows transactional consistency between operational tables and vector embeddings. Sufficient for < 1M chunks.

## 4. Resilience & Decoupling (n8n + Multi-Model Fallback)
- **Decision:** Asynchronous n8n workflows calling webhook-secured endpoints (x-webhook-secret) with exponential retry + automatic LLM fallback (gemini-4-neon -> gemini-3.8-flash) and Dead-Letter routing.
- **Trade-Off:** Slightly higher worst-case latency during failovers, in exchange for zero lost Purchase Orders and high operational reliability.

## 5. Mock Interview Questions (Practice)
1. *How do you prevent prompt injection when your AI agent queries a live SQL database?*
   -> Strict read-only views, parameterized queries, no raw LLM-generated SQL execution, and automated guardrail evals.
2. *How do you know a prompt change didn't break production?*
   -> Automated Golden Dataset Evals (npm run eval) + GitHub Actions CI/CD gating 15 integration/security tests before Cloud Run deploy.
3. *How would you scale PlantaFlow from 1 plant to 50 plants?*
   -> Multi-tenant schema (tenant_id + Row-Level Security in PostgreSQL), Redis caching for frequent RAG queries, and Cloud Run horizontal autoscaling.
