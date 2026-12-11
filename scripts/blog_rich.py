"""Safe, dependency-free rendering of the journal's restricted Markdown dialect."""
import html
import re

def esc(text):
    return html.escape(text, quote=True)

LANGUAGES = {"ts","typescript","js","javascript","python","json","yaml","bash","sql","text"}
FENCE = chr(96)*3
# A section's "code" may hold several blocks, each "language\nbody", joined by a bare fence line.
# A bare fence line can never occur inside a block (it would have closed the fence), so the join is
# unambiguous and the section schema stays {"heading","text","code"} for existing articles.
CODE_JOIN = "\n"+FENCE+"\n"
MAX_CODE_BLOCKS = 3
# Prose words across the five body sections (takeaways and code excluded).
MIN_PROSE = 600
MAX_PROSE = 1500
SECTION_TARGET = 170

def code_blocks(code):
    return [block for block in code.split(CODE_JOIN) if block] if code else []

def parse_rich_markdown(markdown):
    if not isinstance(markdown,str) or len(markdown)>24000:
        raise ValueError("Markdown body")
    sections=[]
    current=None
    fenced=False
    for line in markdown.splitlines():
        if fenced:
            if line.strip()==FENCE:
                fenced=False
            else:
                current["code"]+=line+"\n"
            continue
        if line.startswith(FENCE):
            language=line[len(FENCE):].strip().lower()
            # Specific messages: they are sent back to the writer as repair feedback.
            if current is None:
                raise ValueError("Unsupported Markdown code fence: code must come after a ## section heading")
            if len(code_blocks(current["code"]))>=MAX_CODE_BLOCKS:
                raise ValueError("Unsupported Markdown code fence: section '" + current["heading"][:60]
                                 + f"' has more than {MAX_CODE_BLOCKS} code blocks")
            if language not in LANGUAGES:
                raise ValueError("Unsupported Markdown code fence: language must be one of " + ", ".join(sorted(LANGUAGES)))
            current["code"]=(current["code"].rstrip("\n")+CODE_JOIN if current["code"] else "")+language+"\n"
            fenced=True
        elif line.startswith("## "):
            if current is not None:
                sections.append(current)
            current={"heading":line[3:].strip(),"text":"","code":""}
        elif current is None:
            if line.strip():
                raise ValueError("Markdown must begin with a section heading")
        elif line.startswith(("#","~~~")):
            raise ValueError("Unsupported Markdown block")
        else:
            current["text"]+=line+"\n"
    if fenced:
        raise ValueError("Unsupported Markdown: unclosed code fence")
    if current is not None:
        sections.append(current)
    for section in sections:
        section["text"]=section["text"].strip()
        section["code"]=section["code"].rstrip()
    return sections

def inline(text):
    # Escape first, then only add fixed tags; no raw HTML or arbitrary URL support.
    tokens=re.split(r"("+chr(96)+r"[^"+chr(96)+r"\n]+"+chr(96)+r"|\*\*[^*\n]+\*\*)",text)
    return "".join("<code>"+esc(t[1:-1])+"</code>" if t.startswith(chr(96)) and t.endswith(chr(96)) and len(t)>2
                   else "<strong>"+esc(t[2:-2])+"</strong>" if t.startswith("**") and t.endswith("**") and len(t)>4
                   else esc(t) for t in tokens)

def table_cells(line):
    return [cell.strip() for cell in line.strip().strip("|").split("|")]

def table_rows(lines):
    if len(lines)<3 or not all(line.strip().startswith("|") for line in lines):
        return None
    cells=[table_cells(line) for line in lines]
    if not 2<=len(cells[0])<=5 or any(len(row)!=len(cells[0]) for row in cells):
        return None
    if not all(re.fullmatch(r":?-{3,}:?",c) for c in cells[1]):
        return None
    return cells[0],cells[2:]

def render_prose(text):
    output=[]
    for block in re.split(r"\n\s*\n",text.strip()):
        lines=[line.strip() for line in block.splitlines() if line.strip()]
        if not lines:
            continue
        table=table_rows(lines)
        if table:
            header,rows=table
            output.append('<div class="article-table" tabindex="0" role="region" aria-label="Comparison table"><table><thead><tr>'+
                          "".join('<th scope="col">'+inline(c)+'</th>' for c in header)+'</tr></thead><tbody>'+
                          "".join('<tr>'+"".join('<td>'+inline(c)+'</td>' for c in row)+'</tr>' for row in rows)+'</tbody></table></div>')
        elif all(re.match(r"^[-*] ",line) for line in lines):
            output.append("<ul>"+"".join("<li>"+inline(line[2:])+"</li>" for line in lines)+"</ul>")
        elif all(re.match(r"^\d+\. ",line) for line in lines):
            output.append("<ol>"+"".join("<li>"+inline(re.sub(r"^\d+\. ","",line))+"</li>" for line in lines)+"</ol>")
        elif len(lines)==1 and lines[0].startswith("> Diagram: "):
            continue  # Diagram rendered separately from validated component labels.
        elif all(line.startswith("> ") for line in lines):
            body=" ".join(line[2:] for line in lines)
            kind="warning" if body.lower().startswith("warning:") else "tip"
            output.append('<aside class="article-callout article-callout--'+kind+'">'+inline(body)+'</aside>')
        else:
            output.append("<p>"+inline(" ".join(lines))+"</p>")
    return "".join(output)

KEYWORDS = set("async await function const let var return if else class interface type extends implements import export from new try catch throw for while def self with as None True False in not and or SELECT FROM WHERE JOIN INSERT UPDATE CREATE TABLE null true false".split())
TOKEN = re.compile(r"('[^'\n]*'|\"[^\"\n]*\"|//[^\n]*|#[^\n]*|\b[A-Za-z_][A-Za-z_0-9]*\b|\b\d+(?:\.\d+)?\b)")
def render_code(value):
    first,sep,body=value.partition("\n")
    if sep and first in LANGUAGES:
        language=first
    else:
        language="text"
        body=value
    pieces=[]
    cursor=0
    for match in TOKEN.finditer(body):
        pieces.append(esc(body[cursor:match.start()]))
        token=match[0]
        kind=("keyword" if token in KEYWORDS else "string" if token.startswith(("'",'"'))
              else "comment" if token.startswith(("//","#")) else "number" if token[0].isdigit() else "")
        pieces.append('<span class="syntax-'+kind+'">'+esc(token)+'</span>' if kind else esc(token))
        cursor=match.end()
    pieces.append(esc(body[cursor:]))
    # Keep plain text contiguous for legacy snippets and existing escaping assertions.
    highlighted="".join(pieces) if language!="text" else esc(body)
    return ('<figure class="article-code"><figcaption><span>'+esc(language.upper())+
            '</span><button type="button" class="copy-code" hidden>Copy code</button></figcaption><pre><code>'+
            highlighted+'</code></pre><p class="code-note">Illustrative example — validate in your own environment.</p></figure>')

ARROW = re.compile(r"\s*(?:→|->|=>)\s*")

def flow_labels(sections):
    for section in sections:
        for line in section.get("text","").splitlines():
            if line.startswith("> Diagram: "):
                nodes=[x.strip() for x in ARROW.split(line[len("> Diagram: "):].strip())]
                if len(nodes)==3 and all(3<=len(x)<=36 and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 .:/()+_-]*",x) for x in nodes):
                    return nodes
    return []

def validate_rich(sections):
    # Every broken rule is reported together: the message is the writer's repair feedback, and
    # reporting only the first problem made each retry fix one rule and trip over the next.
    if len(sections)!=6 or sections[0]["heading"].casefold()!="key takeaways":
        found=", ".join(f"'{s['heading'][:40]}'" for s in sections) or "none"
        raise ValueError("Rich article requires ## Key takeaways plus exactly five ## sections. Found: "+found)
    problems=[]
    takeaways=sections[0]["text"].splitlines()
    if not 3<=len(takeaways)<=5 or not all(re.match(r"^[-*] .{12,}",x) for x in takeaways):
        problems.append("Key takeaways must be three to five '- ' bullets of at least 12 characters")
    counts=[(s["heading"],len(s["text"].split())) for s in sections[1:]]
    prose=sum(n for _,n in counts)
    if not MIN_PROSE<=prose<=MAX_PROSE:
        # Per-section feedback: the writer hits section targets far better than an article total.
        detail="; ".join(f"'{h[:50]}' {n} words" for h,n in counts)
        if prose<MIN_PROSE:
            short=[f"'{h[:50]}' +{SECTION_TARGET-n}" for h,n in counts if n<SECTION_TARGET]
            advice=f"Expand each section to about {SECTION_TARGET} words: "+", ".join(short)
        else:
            advice=f"Trim sections to about {SECTION_TARGET} words each"
        problems.append(f"Rich article prose words: {prose}; required {MIN_PROSE}-{MAX_PROSE}. Sections: {detail}. {advice}")
    # Two blocks of 4-24 lines are required; extra short snippets are fine, overlong blocks are not.
    codes=[(s["heading"][:50],block.partition("\n")[0],len(block.splitlines())-1)
           for s in sections for block in code_blocks(s["code"])]
    unlabeled=[f"'{h}'" for h,lang,_ in codes if lang not in LANGUAGES]
    if unlabeled:
        problems.append("Code blocks need a language label from: "+", ".join(sorted(LANGUAGES))+". Unlabeled in "+", ".join(unlabeled))
    too_long=[f"'{h}' {lang} {n} lines" for h,lang,n in codes if n>24]
    if too_long:
        problems.append("Each code block must be at most 24 lines: "+"; ".join(too_long))
    if sum(4<=n for _,_,n in codes)<2:
        found="; ".join(f"'{h}' {lang} {n} lines" for h,lang,n in codes) or "none"
        problems.append("Provide two substantive fenced code examples of 4-24 lines each. Found: "+found)
    # No diagram rule: render_diagram draws a roadmap from the section headings when the model
    # gives no valid "> Diagram:" line.
    blocks=[block for s in sections for block in re.split(r"\n\s*\n",s["text"])]
    if not any(table_rows(b.splitlines()) for b in blocks):
        problems.append("Provide a Markdown comparison table: a header row, a |---| separator row and at least two body rows")
    if not any(re.match(r"^> (?:Tip|Warning):",b,re.I) for b in blocks):
        problems.append("Provide a callout paragraph starting '> Tip:' or '> Warning:'")
    if not any("validat" in s["heading"].lower() or "test" in s["heading"].lower() for s in sections[1:]):
        problems.append("One ## heading must contain 'Validation' or 'Testing'")
    if not any(re.match(r"^[-*] ",b) for b in blocks if b!=sections[0]["text"]):
        problems.append("Provide a '- ' bullet checklist outside Key takeaways")
    if problems:
        raise ValueError("Fix all of these: "+" | ".join(f"({i}) {p}" for i,p in enumerate(problems,1)))

def render_takeaways(sections):
    # The first section is already in the TOC; style it in the ordinary flow.
    return ""

def render_diagram(title,sections,category,cover=False):
    # Deterministic vector illustration, never model-provided SVG or remote images.
    # A model-proposed flow is explicitly illustrative; fallback is a reading roadmap.
    flow=flow_labels(sections)
    body=flow or [s["heading"] for s in sections if s["heading"].casefold()!="key takeaways"][:3]
    while len(body)<3:
        body.append("Engineering review")
    def label(value):
        words=value.split()
        result=[]
        for word in words:
            if result and len(result[-1])+len(word)+1<=18:
                result[-1]+=" "+word
            elif len(result)<2:
                result.append(word[:18])
            else:
                break
        return result
    nodes=[]
    for i,heading in enumerate(body):
        x=14+i*108
        lines=label(heading)
        nodes.append(f'<rect x="{x}" y="45" width="96" height="62" rx="9" class="diagram-node"/>')
        for j,line in enumerate(lines):
            nodes.append(f'<text x="{x+48}" y="{72+j*14}" text-anchor="middle" class="roadmap-text">{esc(line)}</text>')
        if i<2:
            nodes.append(f'<path d="M{x+96} 76h12m-5 -4 5 4 -5 4" class="diagram-wire" fill="none"/>')
    svg='<svg class="cover-diagram roadmap-svg" viewBox="0 0 340 150" aria-hidden="true" focusable="false">'+ "".join(nodes)+'</svg>'
    label_text=esc(category.replace("-"," ").title())
    if cover:
        return '<div class="cover cover--'+esc(category)+' rich-cover" aria-hidden="true"><span class="cover-label">'+label_text+'</span>'+svg+'<span class="cover-index">ILLUSTRATIVE DESIGN</span></div>'
    return ('<figure class="article-roadmap"><div class="cover cover--'+esc(category)+'">'+svg+'</div>'
            '<figcaption><strong>'+('Illustrative architecture.' if flow else 'Reading roadmap.')+'</strong> '+esc(" → ".join(body))+'</figcaption></figure>')
