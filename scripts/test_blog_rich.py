import datetime as dt
import unittest
from blog_schedule import CRONS, choose_slot, plan, slot_number
from blog_rich import parse_rich_markdown, validate_rich, render_prose, render_code, render_diagram

class RichTests(unittest.TestCase):
    def test_two_daily_slots_rotate_all_sources(self):
        day=dt.date(2026,12,2)
        self.assertEqual([choose_slot(c) for c in CRONS],[1,2])
        self.assertNotEqual(plan(day,1)[2],plan(day,2)[2])
        week=[day+dt.timedelta(days=n) for n in range(5)]
        self.assertEqual(len({plan(d,n)[2] for d in week for n in (1,2)}),10)
        self.assertNotEqual(plan(day,1),plan(day+dt.timedelta(days=1),1))
        for invalid in ("0","3","10","x"):
            with self.assertRaises(ValueError):
                slot_number(invalid)

    def test_rich_article(self):
        fence=chr(96)*3
        prose=" ".join(["Illustrative engineering trade-offs require explicit validation and failure recovery."]*21)
        markdown="## Key takeaways\n- Keep interface contracts explicit\n- Validate runtime data separately\n- Monitor failure paths carefully"
        for index, heading in enumerate(("Design choices","Implementation","Failure handling","Trade-offs","Validation checklist")):
            markdown+="\n\n## "+heading+"\n\n"+prose
            if index<2:
                markdown+="\n\n"+fence+"typescript\nconst value = 1;\nif (value) {\n  return value;\n}\n"+fence
            if index==2:
                markdown+="\n\n> Warning: Test failures before release.\n\n> Diagram: Client → Contract validator → Service"
            if index==3:
                markdown+="\n\n| Option | Trade-off |\n| --- | --- |\n| A | Cost |\n| B | Complexity |"
            if index==4:
                markdown+="\n\n- Check invalid responses\n- Verify boundary behavior"
        sections=parse_rich_markdown(markdown)
        validate_rich(sections)
        self.assertIn("syntax-keyword",render_code(sections[1]["code"]))
        self.assertIn("<table>",render_prose(sections[4]["text"]))
        self.assertIn("article-callout--warning",render_prose(sections[3]["text"]))
        self.assertIn("Illustrative architecture",render_diagram("Title",sections,"frontend-engineering"))
        self.assertIn("Contract validator",render_diagram("Title",sections,"frontend-engineering"))

    def test_text_and_diagram_escape(self):
        self.assertNotIn("<script>",render_prose("<script>alert(1)</script>"))
        self.assertNotIn("<script>",render_code("typescript\n<script>alert(1)</script>"))
        self.assertNotIn("<script>",render_diagram("Title",[{"heading":"<script>"}],"frontend-engineering"))

    def test_missing_rich_elements_rejected(self):
        with self.assertRaises(ValueError):
            validate_rich(parse_rich_markdown("## Short\nNo examples."))

if __name__ == "__main__":
    unittest.main()
