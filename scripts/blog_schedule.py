"""Deterministic two-slot daily schedule that rotates through ten sources.

Two articles a day keeps a free-tier provider well inside its daily token limits; the slot and the
day together pick the source, so all ten sources come round every five days.
"""
import datetime as dt
import os
import re

TOPICS = (
    ("frontend-engineering","Angular application architecture","angular/angular"),
    ("frontend-engineering","React component contracts and TypeScript interoperability","facebook/react"),
    ("ai-engineering","Applied AI integration and failure handling","openai/openai-python"),
    ("ai-engineering","Retrieval design and grounded knowledge systems","langchain-ai/langchain"),
    ("harness-engineering","MCP contracts and agent tool boundaries","modelcontextprotocol/specification"),
    ("forward-deployed-engineering","Customer integration and enterprise AI delivery","microsoft/semantic-kernel"),
    ("system-architecture","Distributed system reliability and deployment","kubernetes/kubernetes"),
    ("harness-engineering","Evaluation and regression testing for AI","promptfoo/promptfoo"),
    ("building-in-public","Open-source engineering and repository maintainability","microsoft/TypeScript"),
    ("system-architecture","Observability and practical operational design","prometheus/prometheus"),
)
# 06:10 and 18:10 IST. Off the top of the hour, when GitHub's scheduler is busiest and drops runs.
CRONS = ("40 0 * * *","40 12 * * *")
SLOTS = len(CRONS)
ANGLES = ("Interface boundaries","Failure recovery","Testing and verification","Security and trust",
          "Performance trade-offs","Migration design","Operational readiness","Maintainability",
          "Integration patterns","Observability","Version compatibility","Data contracts",
          "Rollout strategy","Developer experience","Incident prevention","Dependency isolation")
def slot_number(value):
    if not re.fullmatch(r"[1-9]",str(value)) or int(value) > SLOTS:
        raise ValueError(f"Slot must be 1-{SLOTS}")
    return int(value)
def choose_slot(cron="", manual="1"):
    return CRONS.index(cron)+1 if cron else slot_number(manual)
def plan(day, slot):
    category, topic, repo = TOPICS[(day.toordinal()*SLOTS+slot_number(slot)-1)%len(TOPICS)]
    angle = ANGLES[(day.toordinal()+slot*3)%len(ANGLES)]
    return category, topic+" — "+angle, repo
def main():
    slot=choose_slot(os.environ.get("BLOG_CRON",""),os.environ.get("BLOG_MANUAL_SLOT","1"))
    print(f"{slot:02d}")
if __name__ == "__main__":
    main()
