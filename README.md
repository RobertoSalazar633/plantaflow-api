# 🏭 PlantaFlow — AI-Powered Manufacturing & Cold-Storage ERP

[![CI/CD](https://github.com/RobertoSalazar633/plantaflow-api/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/RobertoSalazar633/plantaflow-api/actions)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Google Cloud Run](https://img.shields.io/badge/Google%20Cloud-Run-4285F4?logo=googlecloud&logoColor=white)](https://cloud.google.com/run)
[![Gemini AI](https://img.shields.io/badge/AI-Gemini%20%2B%20RAG%20%2B%20Agents-8E75B2)](https://ai.google.dev/)

> **Production-grade REST API, Hybrid RAG + Live SQL Agent ("Beto IA"), and Resilient n8n Orchestration** built for real-world meat & poultry processing operations in Chile (58+ SKUs, cold-storage traceability, production scheduling, and automated dispatch).

🎥 **Executive Video Demo (3 min):** _[Insert Loom Video URL here]_  
📘 **Live Interactive API Docs (Swagger):** [PlantaFlow Swagger UI](https://plantaflow-api-912494330006.southamerica-west1.run.app/docs)

## 📈 Business Impact

| Operational Challenge | PlantaFlow Solution | Measured Outcome |
| :--- | :--- | :--- |
| Manual cold-storage & pallet tracking | Real-time PostgreSQL views + rack traceability | Instant visibility across 6 chambers & aging alerts |
| Slow access to HACCP manuals & live KPIs | **Beto IA**: Hybrid RAG (pgvector) + Live SQL Agent | **100% accuracy (12/12)** on AI Evals; **~$0.0012–$0.0023 USD/query** |
| Stock-outs & aged pallets in cold storage | **n8n Workflow #1** + secured webhook (/api/alertas/quiebre-stock) | Automated daily alerts for low-stock chambers & pallets >= 15 days |
| Manual entry of B2B Purchase Orders | **n8n Workflow #2** + resilient LLM extractor (/api/documentos/procesar-oc) | Structured JSON extraction with auto-retries & multi-model fallback |

## 🏗️ System Architecture

```mermaid
flowchart LR
    A[Angular Web + Android] --> API[Cloud Run: Express API + JWT/RBAC]
    C[n8n Orchestrator] -->|x-webhook-secret| ALERTS[Webhooks: Alerts & PO Extractor]
    API & ALERTS --> PG[(PostgreSQL + pgvector)]
    API --> RAG[Beto IA: Hybrid RAG + Live SQL]
    RAG & ALERTS --> LLM1[Primary: gemini-4-neon]
    LLM1 -.->|Auto-retry + Fallback| LLM2[Fallback: gemini-3.8-flash]
```

## 📊 Engineering & AI Observability

- **CI/CD:** GitHub Actions runs **5 test suites (15 automated tests)** on every PR before deploying to Cloud Run.
- **AI Evals:** 100.0% accuracy (12/12), prompt-injection guardrails, and real usageMetadata token cost tracking.
- **n8n Workflows:** Versioned in n8n/flujo-1-alertas-quiebre-stock.json and n8n/flujo-2-procesamiento-oc.json.

## 👤 Author

**Roberto Salazar** — *Applied AI Engineer & Industrial Operations Specialist*
