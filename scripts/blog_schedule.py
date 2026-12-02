"""Deterministic ten-slot schedule, with a distinct source and angle per slot."""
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
CRONS = ("30 0 * * *","0 2 * * *","30 3 * * *","0 5 * * *","30 6 * * *",
         "0 8 * * *","30 9 * * *","0 11 * * *","30 12 * * *","0 14 * * *")
ANGLES = ("Interface boundaries","Failure recovery","Testing and verification","Security and trust",
          "Performance trade-offs","Migration design","Operational readiness","Maintainability",
          "Integration patterns","Observability","Version compatibility","Data contracts",
          "Rollout strategy","Developer experience","Incident prevention","Dependency isolation")
def slot_number(value):
    if not re.fullmatch(r"(?:[1-9]|10)",str(value)):
        raise ValueError("Slot must be 1-10")
    return int(value)
def choose_slot(cron="", manual="1"):
    return CRONS.index(cron)+1 if cron else slot_number(manual)
def plan(day, slot):
    category, topic, repo = TOPICS[slot_number(slot)-1]
    angle = ANGLES[(day.toordinal()+slot*3)%len(ANGLES)]
    return category, topic+" — "+angle, repo
def main():
    slot=choose_slot(os.environ.get("BLOG_CRON",""),os.environ.get("BLOG_MANUAL_SLOT","1"))
    print(f"{slot:02d}")
if __name__ == "__main__":
    main()
