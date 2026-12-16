"""Generates the extra seed content: 50,000 questions and 50,000 templates on top of content/.

  python tools/extra_content.py          # writes seed/extra-questions.json.gz, seed/extra-templates.json.gz

The API seeds MongoDB with content/ plus these files on its first start (apps/api ai-chat
ContentSeedService) and builds the engine's content folder from the database.

Questions (ids "<topic>.y.<subtopic>.<frame>", scenarios "<topic>.y.<subtopic>[.pN]"):
  - every subtopic in vendor/qbulk_specs.py gets the frames qbulk did not use for it
    (qbulk keeps 20 per subtopic), including the new frames in tools/extra_frames.py;
  - every new subtopic in tools/extra_specs.py gets all frames that fit it;
  - frames are grouped into scenarios of up to 20 linked questions, routed like qbulk does.

Templates (ids "<category>_y_<n>"): new lines are built only inside an existing bucket
(category, tags, topics, mood), so a line never moves to a context it was not written for:
  - first sentence of one template + the rest of another (same bucket, slots not repeated);
  - a category opener + a template without its own opener ("Oh, " + "that sounds fun!");
  - a one-sentence template + a category closer.
Each bucket gets new lines in proportion to its size, and the new lines of a bucket share half
of the bucket's original weight, so hand-written lines stay the most likely ones.
"""
import gzip
import json
import pathlib
import random
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from vendor import qbulk  # noqa: E402
from vendor.qbulk_specs import SPECS  # noqa: E402
from extra_frames import EXTRA_FRAMES  # noqa: E402
from extra_specs import EXTRA_SPECS  # noqa: E402

PKG = HERE.parent
CONTENT = PKG / "content"
SEED = PKG / "seed"
QUESTION_TARGET = 50_000
TEMPLATE_TARGET = 50_000
NEW_SHARE = 0.5
PER_SCENARIO = 20
MIN_SCENARIO = 6
FRAMES = qbulk.FRAMES + EXTRA_FRAMES
ENTRY_ROLES = ["E", "O", "A", "D", "Y", "N"]


# ====================================================================== questions
NO_SINGULAR = {"sunglasses", "glasses", "clothes", "jeans", "trousers", "scissors", "headphones"}
PHRASE_WORDS = re.compile(r"\b(?:who|and|at|from|in|for|with|that|of|on|to|after|before|as)\b")
OTHERS = re.compile(r"\b(?:your friends|people|someone|anyone|a friend|a child|children|your family|schools|everyone|"
                    r"older|young|a visitor|your partner|your parents)\b", re.I)


def singular_ok(spec):
    """{np_sg} only works when the noun phrase ends in its plural head noun ("art galleries")."""
    np = spec["np"]
    return (np.split()[-1].lower() not in NO_SINGULAR and not PHRASE_WORDS.search(np)
            and qbulk.singular(np) != np)


def fits(frame, spec):
    """qbulk.applies plus checks for wording that only some subtopics can carry."""
    if not qbulk.applies(frame, spec): return False
    raw = " ".join(frame.texts + frame.sugg + (frame.opts or []))
    phrase = f"{spec['np']} {spec.get('vp', '')}"
    if "{np_sg}" in raw and not singular_ok(spec): return False
    # "Do your friends {vp}?" with vp "swim for your health": the frame's subject is someone else
    if re.search(r"\byour(?:self)?\b", phrase) and OTHERS.search(raw): return False
    # "Who do you usually {vp} with?" with vp "study with friends"
    if re.search(r"\bwith\b", phrase) and re.search(r"\bwith\b", raw): return False
    if re.search(r"\bfriends?\b", phrase) and re.search(r"\bfriends?\b", raw): return False
    return True


def pick_scenario(pool, usage, rng):
    """Chooses up to PER_SCENARIO frames from pool like qbulk: a fixed mix of roles first."""
    by_role = {}
    for f in pool:
        by_role.setdefault(f.role, []).append(f)
    chosen = []
    for role, k in qbulk.ROLE_PLAN:
        ranked = sorted(by_role.get(role, []), key=lambda f: (usage.get(f.key, 0), rng.random()))
        chosen += ranked[:k]
    rest = sorted((f for f in pool if f not in chosen), key=lambda f: (usage.get(f.key, 0), rng.random()))
    chosen += rest[: max(0, PER_SCENARIO - len(chosen))]
    return chosen[:PER_SCENARIO]


def link(topic, chosen, ids):
    """Next-question routing for one scenario, as qbulk.build_topic does it."""
    role_ids = {}
    for f, qid in zip(chosen, ids):
        role_ids.setdefault(f.role, []).append(qid)
    routes = []
    for i, (f, qid) in enumerate(zip(chosen, ids)):
        chain = list(ids[i + 1:i + 3])
        n = {}
        if f.typ == "yn" and f.role == "E":
            yes = [x for x in role_ids.get("Y", []) if x != qid][:2]
            no = [x for x in role_ids.get("N", []) if x != qid][:2]
            if yes: n["yes"] = yes
            if no: n["no"] = no
        extra = [x for x in role_ids.get("O", []) + role_ids.get("D", []) if x != qid and x not in chain]
        if extra:
            chain.append(extra[(i * 7) % len(extra)])
        if chain: n["any"] = chain
        if topic == "smalltalk":
            n = {}
            entry_ids = [x for g, x in zip(chosen, ids) if g.role == "E"]
            if f.role == "E":
                k = entry_ids.index(qid)
                n["any"] = [x for j, x in enumerate(y for g, y in zip(chosen, ids) if g.role != "E")
                            if j % len(entry_ids) == k]
        routes.append(n)
    return routes


def entries_of(chosen, ids, topic):
    e = [qid for f, qid in zip(chosen, ids) if f.role == "E"]
    if e:
        return e
    # No entry frame left for this subtopic: open with the broadest roles available.
    order = sorted(zip(chosen, ids), key=lambda p: ENTRY_ROLES.index(p[0].role))
    return [qid for _, qid in order[:2]]


def build_subtopic(topic, spec, pool, title, usage, rng):
    """Splits pool into scenarios; returns (scenarios, questions)."""
    scenarios, questions = [], []
    slots = qbulk.slots_for(spec)
    base = f"{topic}.y.{spec['id']}"
    part = 0
    while len(pool) >= MIN_SCENARIO:
        chosen = pick_scenario(pool, usage, rng)
        pool = [f for f in pool if f not in chosen]
        if len(pool) < MIN_SCENARIO:  # too few left for their own scenario: keep them here
            chosen += pool
            pool = []
        for f in chosen:
            usage[f.key] = usage.get(f.key, 0) + 1
        part += 1
        if topic == "smalltalk" and not any(f.role == "E" for f in chosen):
            continue  # smalltalk chains start from entry questions only
        if not any(f.role == "E" for f in chosen):
            # the routing chain runs forward, so the fallback entry must come first
            chosen.sort(key=lambda f: ENTRY_ROLES.index(f.role))
        ids = [f"{base}.{f.key}" for f in chosen]
        for f, qid, n in zip(chosen, ids, link(topic, chosen, ids)):
            q = {"id": qid, "lv": f.lv, "type": qbulk.TYPES[f.typ],
                 "t": [qbulk.render(t, slots) for t in f.texts],
                 "s": [qbulk.render(s, slots) for s in f.sugg]}
            if n: q["n"] = n
            q["kw"] = spec["kw"]
            if f.opts: q["opts"] = [qbulk.render(o, slots) for o in f.opts]
            if f.tense != "present": q["tense"] = f.tense
            questions.append(q)
        sid = base if part == 1 else f"{base}.p{part}"
        name = title if part == 1 else f"{title} (part {part})"
        scenarios.append({"id": sid, "title": name, "lv": "A1-C2", "entry": entries_of(chosen, ids, topic), "w": 1.0, "_q": ids})
    return scenarios, questions


def generate_questions():
    rng, usage = random.Random(20261216), {}
    out = {}
    for topic in SPECS:
        data = json.loads((CONTENT / "questions" / f"{topic}.json").read_text(encoding="utf-8"))
        used = {}
        for q in data["questions"]:
            parts = q["id"].split(".")
            if len(parts) == 4 and parts[1] == "x":
                used.setdefault(parts[2], set()).add(parts[3])
        known = {s["id"] for s in SPECS[topic]}
        for s in EXTRA_SPECS.get(topic, []):
            if s["id"] in known:
                raise ValueError(f"{topic}: subtopic {s['id']} already exists in qbulk_specs")
            known.add(s["id"])
        scenarios, questions = [], []
        for spec in SPECS[topic]:
            pool = [f for f in FRAMES if fits(f, spec) and f.key not in used.get(spec["id"], set())]
            sc, qs = build_subtopic(topic, spec, pool, f"{spec['title']} (part 2)", usage, rng)
            # the leftover scenario of an existing subtopic is its "part 2", "part 3", ...
            for s in sc:
                m = re.search(r"\(part (\d+)\) \(part (\d+)\)$", s["title"])
                if m: s["title"] = s["title"][: m.start()] + f"(part {int(m.group(2)) + 1})"
            scenarios += sc; questions += qs
        for spec in EXTRA_SPECS.get(topic, []):
            pool = [f for f in FRAMES if fits(f, spec)]
            sc, qs = build_subtopic(topic, spec, pool, spec["title"], usage, rng)
            scenarios += sc; questions += qs
        out[topic] = {"scenarios": scenarios, "questions": questions}
    trim_questions(out, QUESTION_TARGET)
    check_questions(out)
    for v in out.values():
        for sc in v["scenarios"]:
            del sc["_q"]
    return out


def check_questions(out):
    """Every route and entry points to an existing question; every question is reachable."""
    for topic, v in out.items():
        qmap = {q["id"]: q for q in v["questions"]}
        if len(qmap) != len(v["questions"]): raise SystemExit(f"{topic}: duplicate question ids")
        reached = set()
        for sc in v["scenarios"]:
            todo = list(sc["entry"])
            while todo:
                qid = todo.pop()
                if qid not in qmap: raise SystemExit(f"{sc['id']}: unknown question {qid}")
                if qid in reached: continue
                reached.add(qid)
                for ids in qmap[qid].get("n", {}).values():
                    todo += ids
        lost = set(qmap) - reached
        if lost: raise SystemExit(f"{topic}: {len(lost)} unreachable questions, e.g. {sorted(lost)[:3]}")


def trim_questions(out, target):
    total = sum(len(v["questions"]) for v in out.values())
    if total < target:
        raise SystemExit(f"only {total} questions generated, {target} wanted: add subtopics or frames")
    topics = list(out)
    i = 0
    while total > target:
        t = out[topics[i % len(topics)]]
        i += 1
        last = t["scenarios"][-1]
        size = scenario_size(t, last)
        if size <= total - target:
            drop_scenario(t, last)
            total -= size
        else:
            # remove single questions from a scenario with enough non-entry questions to spare
            excess = total - target
            sc = next(x for x in reversed(t["scenarios"])
                      if len([q for q in scenario_questions(t, x) if q not in x["entry"]]) > excess)
            for _ in range(excess):
                drop_last_question(t, sc)
            total = target


def scenario_questions(t, sc):
    """The scenario's own question ids, in order."""
    return list(sc["_q"])


def scenario_size(t, sc):
    return len(scenario_questions(t, sc))


def drop_scenario(t, sc):
    ids = set(scenario_questions(t, sc))
    t["scenarios"].remove(sc)
    t["questions"] = [q for q in t["questions"] if q["id"] not in ids]


def drop_last_question(t, sc):
    ids = scenario_questions(t, sc)
    victim = next(q for q in reversed(t["questions"]) if q["id"] in ids and q["id"] not in sc["entry"])
    t["questions"].remove(victim)
    sc["_q"].remove(victim["id"])
    for q in t["questions"]:
        n = q.get("n")
        if not n: continue
        for k in list(n):
            n[k] = [x for x in n[k] if x != victim["id"]]
            if not n[k]: del n[k]
        if not n: del q["n"]


# ====================================================================== templates
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]


def lv_range(lv):
    if lv == "*": return (0, 5)
    a, _, b = lv.partition("-")
    return (LEVELS.index(a), LEVELS.index(b or a))


def meet(*lvs):
    lo = max(lv_range(l)[0] for l in lvs); hi = min(lv_range(l)[1] for l in lvs)
    if lo > hi: return None
    if (lo, hi) == (0, 5): return "*"
    return LEVELS[lo] if lo == hi else f"{LEVELS[lo]}-{LEVELS[hi]}"


LOWER_SLOTS = {"{X}": "{x}", "{It}": "{it}", "{Do_ing}": "{do_ing}"}
UPPER_SLOTS = {v: k for k, v in LOWER_SLOTS.items()}
KEEP_CASE = ("I ", "I'", "OK", "TV", "English", "Lola", "{name}", "\"")


def lower_first(t):
    for a, b in LOWER_SLOTS.items():
        if t.startswith(a): return b + t[len(a):]
    if t.startswith(KEEP_CASE): return t
    if t.startswith("{"): return None  # other slots: the filled value's case is unknown
    return t[0].lower() + t[1:]


def upper_first(t):
    for a, b in UPPER_SLOTS.items():
        if t.startswith(a): return b + t[len(a):]
    return t[0].upper() + t[1:] if t and t[0].isalpha() else t


def first_word(t):
    m = re.match(r"[\"{]?([A-Za-z']+)", t)
    return m.group(1).lower() if m else ""


# A short lead-in clause followed by more text ("Fine by me! Let's ...", "Here's one: which ...") or a
# leading conjunction: such a line already has its opener, and a second one would stack.
LEAD_IN = re.compile(r"^(?:\S+\s){0,3}\S+?[!,:?]\s")
CONJ = re.compile(r"^(?:and|but|since|because|or|so)\b", re.I)
WORD = re.compile(r"[a-z']+")
STOP = {"that's", "this", "that", "your", "with", "have", "what", "it's", "there", "about", "really", "very",
        "just", "some", "from", "they", "them", "would", "could", "will", "been", "when", "then", "than", "more",
        "here", "here's", "you're", "i'm", "were", "much", "also"}


def has_lead_in(t):
    return bool(LEAD_IN.match(t) or CONJ.match(t))


def content(t):
    return {w for w in WORD.findall(SLOT.sub(" ", t.lower())) if len(w) >= 4 and w not in STOP}


def repeats(a, b):
    """Parts that share a content word say the same thing twice ("meet you" ... "meet you")."""
    return bool(content(a) & content(b))


def attach(opener, core):
    """opener + core: "Oh," + "that's nice!" or "I see." + "That's nice!"."""
    if first_word(opener) == first_word(core) or has_lead_in(core) or repeats(opener, core): return None
    if opener.endswith((",", ":")) or opener == "And":
        low = lower_first(core)
        return None if low is None else f"{opener} {low}"
    return f"{opener} {upper_first(core)}"


# Leading interjections that can be swapped for another opener (longest first).
STRIP = re.compile(
    r"^(?:Oh, really\?|Oh, wow!|Oh, nice!|Oh, I see[.!]|Ah, I see[.!]|I see[.!]|Oh no[!,.]|Oh dear[!,.]|"
    r"Oh[,!]|Ah[,!]|Ooh[,!]|Aw+[,!]|Wow[,!]|Hmm[,.]|Mm[,.]|OK[,!.]|Okay[,!.]|Alright[,!.]|Right[,!.]|"
    r"Well[,.]|So[,]|Now[,]|Anyway[,]|Nice[!.]|Great[!.]|Cool[!.]|Interesting[!.]|Sure[!,]|Of course[!,]|"
    r"No problem[!.]|Yes[!,]|Yeah[!,]|Haha[!,]|Ha[!,]|Tell me[,]|Out of interest[,]|I'm curious:|Just curious[,])\s+")
SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z{\"])")
SLOT = re.compile(r"\{\w+\}")

L = lambda lv, *xs: [(lv, x) for x in xs]
N_REACT = L("*", "Oh,", "Ah,", "I see.", "Oh, I see.", "Right,", "OK,") + L("A2-C2", "Ah, I see.", "Got it.", "Hmm,") + L("B1-C2", "Mm,", "Right.")
P_REACT = L("*", "Oh, nice!", "Ooh,", "Oh, cool!", "Nice!", "Aw,") + L("A2-C2", "How nice!", "Oh, lovely!", "Oh, wow!") + L("B1-C2", "Brilliant!", "Oh, how fun!")
NEG_REACT = L("*", "Oh dear.", "Oh no.", "Aw,", "Oh,", "Ah,") + L("A2-C2", "Hmm,", "Oh, I see.") + L("B1-C2", "Ouch.")
Q_OPEN = (L("*", "So,", "And", "Tell me,", "OK,") + L("A2-C2", "Out of interest,", "Just curious,", "I wonder,", "Now,", "By the way,")
          + L("B1-C2", "I'm curious:", "If you don't mind me asking,", "Quick question:", "I'd love to know:"))
Q_LEAD_N = L("*", "I see.", "OK.", "Got it.", "Right.") + L("A2-C2", "Ah, OK.") + L("B1-C2", "Mm-hm.")
Q_LEAD_P = L("*", "Nice!", "Cool!") + L("A2-C2", "That's great!", "How nice!")
Q_LEAD_NEG = L("*", "Oh dear.", "Oh no.") + L("A2-C2", "Hmm.")
SOFT = L("*", "OK!", "Alright!", "Great!") + L("A2-C2", "Sure!", "Right!", "Perfect!") + L("B1-C2", "Sounds good!", "Lovely!")
CALM = L("*", "Hey,", "Oh,", "Don't worry.") + L("A2-C2", "No worries!", "That's fine.", "Honestly,") + L("B1-C2", "Hey, no stress.")

QUESTION_CATS = {"GENERIC_FOLLOWUP", "WHY_FOLLOWUP", "THIRD_PERSON_FOLLOWUP", "OPINION_QUESTION", "COMPARISON_QUESTION",
                 "TOPIC_DISCOVERY", "ASK_NAME"}

CLOSERS = {
    "SHOW_INTEREST": {"positive": L("*", "Thanks for sharing!", "I love hearing that.") + L("A2-C2", "That's great to hear.", "How fun!", "That makes me smile."),
                      "neutral": L("*", "Thanks for telling me.") + L("A2-C2", "That's good to know.", "I like hearing about that.", "That's interesting."),
                      "negative": L("*", "Thanks for telling me.") + L("A2-C2", "I understand.", "That's fair.")},
    "EMPATHY": {"*": L("*", "Thanks for telling me.", "I'm here to listen.") + L("A2-C2", "Take care of yourself.", "I hope things get better soon.", "That's never easy.")
                + L("B1-C2", "It's OK to feel that way.", "Go easy on yourself.")},
    "ENCOURAGE": {"*": L("*", "Keep it up!", "Good job!", "Nice work!") + L("A2-C2", "You're doing really well.", "Your English is getting better.") + L("B1-C2", "That's a great way to put it.")},
    "SURPRISE": {"positive": L("*", "That's amazing!") + L("A2-C2", "I didn't expect that!", "How interesting!"),
                 "neutral": L("*", "I didn't expect that!") + L("A2-C2", "How interesting!", "That's new to me.")},
    "AGREE": {"*": L("*", "I think so too.") + L("A2-C2", "I'm with you on that.", "We think alike!") + L("B1-C2", "Great minds think alike.", "You make a good point.")},
    "DISAGREE": {"*": L("A2-C2", "It's good to hear different opinions.", "Everyone sees it differently.") + L("B1-C2", "That's what makes conversations fun.", "I respect your view.")},
    "DONT_KNOW_REASSURE": {"*": L("*", "No pressure!", "Don't worry about it.") + L("A2-C2", "We can come back to it later.", "There's no wrong answer.") + L("B1-C2", "Let's try something else.")},
    "THANKS_REPLY": {"*": L("*", "Anytime!", "It's my pleasure.") + L("A2-C2", "I'm happy to help.", "I enjoy our chats too.")},
    "GREETING": {"*": L("*", "It's great to see you.", "Let's practice together.") + L("A2-C2", "I'm happy you're here.", "Let's have some fun with English.")},
    "GREETING_RETURN": {"*": L("*", "It's great to see you again.") + L("A2-C2", "I missed our chats.", "I'm happy you're back.")},
    "NAME_ACK": {"*": L("*", "Let's have a great chat.") + L("A2-C2", "What a lovely name.", "I'm happy to meet you.")},
    "INTRODUCTION": {"*": L("*", "Let's chat!") + L("A2-C2", "I'm happy to practice with you.", "Mistakes are welcome here.")},
    "TOPIC_INTRO": {"*": L("*", "This will be fun.") + L("A2-C2", "I'm looking forward to it.", "I have some good questions.")},
    "CHANGE_TOPIC": {"*": L("*", "This will be fun.") + L("A2-C2", "Let's see what you think.", "I'm curious about this one.")},
    "CONTINUE": {"*": L("*", "Here we go!") + L("A2-C2", "You're doing great.", "This one is fun.")},
    "END": {"*": L("*", "Have a great day!", "See you soon!") + L("A2-C2", "Take care!", "Keep practicing!") + L("B1-C2", "I'll be here when you're ready.")},
    "CLARIFY_REPHRASE": {"*": L("A2-C2", "Take your time.")},
    "SHARE_EXPERIENCE": {"*": L("A2-C2", "Thanks for telling me about it.", "It sounds like a lot of fun.")},
    "SUGGESTION": {"*": L("A2-C2", "It might help!", "Just an idea!") + L("B1-C2", "It could make a difference.")},
}

OPENERS = {
    "SHOW_INTEREST": None,  # mood-dependent, see openers_for
    "EMPATHY": NEG_REACT,
    "ENCOURAGE": SOFT,
    "SURPRISE": L("*", "Wow!", "Whoa!", "Oh!") + L("A2-C2", "No way!", "Really?") + L("B1-C2", "Seriously?"),
    "AGREE": L("*", "Yes!", "Exactly!", "True!") + L("A2-C2", "Totally!", "Absolutely!", "Definitely!") + L("B1-C2", "Spot on!"),
    "DISAGREE": L("*", "Hmm.", "I see.") + L("A2-C2", "Interesting.", "Well,", "Fair enough.") + L("B1-C2", "Hmm, interesting."),
    "DONT_KNOW_REASSURE": CALM,
    "THANKS_REPLY": L("*", "Aw,", "Oh,") + L("A2-C2", "Of course!", "No problem!") + L("B1-C2", "Not at all!"),
    "CLARIFY_REPHRASE": L("*", "Sure!", "Of course!", "OK!") + L("A2-C2", "No worries!", "Sure thing!", "No problem!"),
    "RETURN_TO_QUESTION": L("*", "OK,", "Alright,", "So,") + L("A2-C2", "Now,", "Anyway,", "Well,") + L("B1-C2", "Right then,"),
    "MEANING": L("*", "Sure!", "Of course!") + L("A2-C2", "Good question!", "Happy to help!"),
    "MEMORY_REFERENCE": L("*", "Oh,", "Hey,") + L("A2-C2", "By the way,", "Also,") + L("B1-C2", "Oh, and"),
    "VOCAB_INTRO": L("*", "Oh,") + L("A2-C2", "By the way,", "Here's something useful.") + L("B1-C2", "Before I forget,"),
    "REVIEW_TIP": L("*", "Oh,") + L("A2-C2", "By the way,", "Remember,"),
    "SUGGESTION": L("*", "Hmm,", "Well,") + L("A2-C2", "You know,", "Here's a thought:", "Just an idea:"),
    "SHARE_EXPERIENCE": L("*", "Oh,", "Ah,", "Ooh,") + L("A2-C2", "You know,", "Honestly,"),
    "EXPLAIN_REASON": L("*", "Well,") + L("A2-C2", "Good question!", "Honestly,"),
    "GIVE_OPINION": L("*", "Hmm.", "Well,") + L("A2-C2", "Honestly?", "Good question!"),
    "ANSWER_BACK": L("*", "Oh!", "Aw,") + L("A2-C2", "Ha!", "Thanks for asking!"),
    "USER_QUESTION_REPLY": L("*", "Oh,", "Ha!") + L("A2-C2", "Good question!", "Well,"),
    "SHORT_ANSWER_NUDGE": Q_LEAD_N + L("A2-C2", "Nice!"),
    "WRAP_UP_OFFER": L("*", "Wow!", "Great!") + L("A2-C2", "Well done!", "Nice work!"),
    "TOPIC_INTRO": SOFT, "CHANGE_TOPIC": SOFT, "CONTINUE": SOFT,
    "END": L("*", "OK!", "Alright!") + L("A2-C2", "Well,", "Great!"),
}


def openers_for(cat, mood, tags):
    neg_ctx = mood == "negative" or any(t in tags for t in ("ctx:no", "ctx:adj_neg"))
    if cat in QUESTION_CATS:
        return Q_OPEN
    if cat == "SHOW_INTEREST":
        if neg_ctx: return NEG_REACT + N_REACT
        if mood == "positive": return P_REACT + N_REACT
        return N_REACT
    return OPENERS.get(cat) or []


def leads_for(cat, mood, tags):
    if cat not in QUESTION_CATS or cat in ("ASK_NAME", "TOPIC_DISCOVERY"): return []
    if mood == "negative" or any(t in tags for t in ("ctx:no", "ctx:adj_neg")): return Q_LEAD_N + Q_LEAD_NEG
    if any(t in tags for t in ("ctx:adj_pos", "ctx:likes", "ctx:achievement")): return Q_LEAD_N + Q_LEAD_P
    return Q_LEAD_N


def closers_for(cat, mood):
    c = CLOSERS.get(cat)
    if not c: return []
    return c.get("*") or c.get(mood or "neutral") or c.get("neutral") or []


def one_sentence(t):
    return len(SENT.split(t)) == 1


def ok_text(t):
    if not t or "  " in t or t.count("{") != t.count("}"): return False
    if not t.rstrip('"').endswith((".", "!", "?")): return False
    slots = SLOT.findall(t)
    return len(slots) == len(set(slots)) or all(s in ("{x}",) for s in slots)


def bucket_key(t):
    return (t["cat"], tuple(sorted(t.get("tags", []))), tuple(sorted(t.get("topics", []))), t.get("mood"))


def candidates(cat, mood, tags, items, rng):
    """New (lv, text) lines for one bucket, best kinds first."""
    out = []
    # 1. head of one template + tail of another
    heads, tails = [], []
    for it in items:
        parts = SENT.split(it["t"], maxsplit=1)
        if len(parts) == 2:
            heads.append((it["lv"], parts[0])); tails.append((it["lv"], parts[1]))
    heads = list(dict.fromkeys(heads)); tails = list(dict.fromkeys(tails))
    for lh, h in heads:
        for lt, tl in tails:
            if first_word(h) == first_word(tl) or has_lead_in(tl) or repeats(h, tl): continue
            if h.endswith("?") and tl.rstrip('"').endswith("?") and one_sentence(tl): continue
            if set(SLOT.findall(h)) & set(SLOT.findall(tl)): continue
            lv = meet(lh, lt)
            if lv: out.append((1, lv, f"{h} {tl}"))
    # 2. opener + template without its own opener
    ops = openers_for(cat, mood, tags)
    leads = leads_for(cat, mood, tags)
    for it in items:
        core = STRIP.sub("", it["t"], count=1)
        if not core or not re.match(r"[A-Za-z{\"]", core): continue
        for lo, o in ops:
            text = attach(o, core)
            lv = text and meet(lo, it["lv"])
            if lv: out.append((2, lv, text))
        for ll, lead in leads:
            for lo, o in Q_OPEN:
                inner = attach(o, core)
                text = inner and not repeats(lead, inner) and f"{lead} {upper_first(inner)}"
                lv = text and meet(ll, lo, it["lv"])
                if lv: out.append((3, lv, text))
    # 3. one sentence + closer
    cls = closers_for(cat, mood)
    for it in items:
        t = it["t"]
        if not one_sentence(t) or t.endswith("?") or cat in QUESTION_CATS: continue
        for lc, c in cls:
            if first_word(c) == first_word(t) or repeats(c, t): continue
            lv = meet(lc, it["lv"])
            if lv: out.append((2, lv, f"{t} {c}"))
    rng.shuffle(out)
    out.sort(key=lambda x: x[0])
    return [(lv, t) for _, lv, t in out]


def generate_templates():
    rng = random.Random(20261216)
    base = json.loads((CONTENT / "templates.json").read_text(encoding="utf-8"))["templates"]
    seen_text = {(t["cat"], t["t"].lower()) for t in base}
    buckets = {}
    for t in base:
        buckets.setdefault(bucket_key(t), []).append(t)
    pools = {}
    for key, items in buckets.items():
        cat, tags, _, mood = key
        pool, local = [], set()
        for lv, text in candidates(cat, mood, set(tags), items, rng):
            k = (cat, text.lower())
            if k in seen_text or k in local or not ok_text(text): continue
            local.add(k); pool.append((lv, text))
        pools[key] = pool
    # Quotas: the same share of every bucket's size, limited by what the bucket can produce.
    lo, hi = 0.0, 1000.0
    for _ in range(60):
        r = (lo + hi) / 2
        if sum(min(len(pools[k]), int(r * len(buckets[k]))) for k in buckets) < TEMPLATE_TARGET: lo = r
        else: hi = r
    quota = {k: min(len(pools[k]), int(hi * len(buckets[k]))) for k in buckets}
    over = sum(quota.values()) - TEMPLATE_TARGET
    for k in sorted(quota, key=lambda k: -quota[k]):
        if over <= 0: break
        quota[k] -= 1; over -= 1
    if sum(quota.values()) != TEMPLATE_TARGET:
        raise SystemExit(f"only {sum(quota.values())} templates possible, {TEMPLATE_TARGET} wanted")
    new, counters, taken = [], {}, set()
    for key, items in buckets.items():
        chosen = []
        for lv, text in pools[key]:
            if len(chosen) >= quota[key]: break
            k = (key[0], text.lower())
            if k in taken: continue  # same text in a sibling bucket
            taken.add(k); chosen.append((lv, text))
        if not chosen: continue
        weight = sum(t.get("w", 1.0) for t in items) * NEW_SHARE / len(chosen)
        cat, tags, topics, mood = key
        for lv, text in chosen:
            n = counters[cat] = counters.get(cat, 0) + 1
            d = {"id": f"{cat.lower()}_y_{n}", "cat": cat, "t": text, "lv": lv}
            if mood: d["mood"] = mood
            if tags: d["tags"] = list(tags)
            if topics: d["topics"] = list(topics)
            d["w"] = max(round(weight, 4), 0.001)
            new.append(d)
    # sibling-bucket collisions can leave us a few short: top up from the largest pools
    for key in sorted(buckets, key=lambda k: -len(pools[k])):
        if len(new) >= TEMPLATE_TARGET: break
        cat, tags, topics, mood = key
        w = next((d["w"] for d in new if d["cat"] == cat and tuple(sorted(d.get("tags", []))) == tags
                  and tuple(sorted(d.get("topics", []))) == topics and d.get("mood") == mood), 0.01)
        for lv, text in pools[key]:
            if len(new) >= TEMPLATE_TARGET: break
            k = (cat, text.lower())
            if k in taken: continue
            taken.add(k)
            n = counters[cat] = counters.get(cat, 0) + 1
            d = {"id": f"{cat.lower()}_y_{n}", "cat": cat, "t": text, "lv": lv}
            if mood: d["mood"] = mood
            if tags: d["tags"] = list(tags)
            if topics: d["topics"] = list(topics)
            d["w"] = w
            new.append(d)
    return new[:TEMPLATE_TARGET], counters


# ====================================================================== write
def write_gz(path, data):
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(path, "wb") as f:
        with gzip.GzipFile(fileobj=f, mode="wb", mtime=0, filename="") as gz:
            gz.write(raw)
    return len(raw), path.stat().st_size


def main():
    SEED.mkdir(exist_ok=True)
    questions = generate_questions()
    nq = sum(len(v["questions"]) for v in questions.values())
    ns = sum(len(v["scenarios"]) for v in questions.values())
    raw, gz = write_gz(SEED / "extra-questions.json.gz", {"version": 1, "topics": questions})
    print(f"questions: {nq} in {ns} scenarios ({raw // 1024} KiB, {gz // 1024} KiB gzipped)")
    for t, v in questions.items():
        print(f"  {t:22} {len(v['scenarios']):4} scenarios {len(v['questions']):6} questions")
    templates, counters = generate_templates()
    raw, gz = write_gz(SEED / "extra-templates.json.gz", {"version": 1, "templates": templates})
    print(f"templates: {len(templates)} ({raw // 1024} KiB, {gz // 1024} KiB gzipped)")
    for c, n in sorted(counters.items(), key=lambda x: -x[1]):
        print(f"  {c:24} {n}")


if __name__ == "__main__":
    main()
