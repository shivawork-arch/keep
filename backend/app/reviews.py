"""What became of each conflict KEEP found on a pull request.

A conflict is `open` until a later push stops breaking the decision (`fixed`) or somebody
replies `keep: intentional` (`kept`). Fixed rules, in code.
"""


def conflicts_after_review(before: list[dict], flagged: list[tuple[str, str]], reviewed: set[str],
                           in_pr: set[str]) -> list[dict]:
    """The PR's conflicts after a review that checked the `reviewed` files and flagged (decision, file) pairs.

    A review only looks at files that changed since the last one, so an open conflict in any other file stays open.
    """
    found = dict.fromkeys(flagged)
    after = []
    for c in before:
        pair = (c["id"], c["file"])
        if pair in found:
            after.append({**c, "outcome": "open"})
        elif c["outcome"] == "open" and (c["file"] in reviewed or c["file"] not in in_pr):
            after.append({**c, "outcome": "fixed"})
        else:
            after.append(c)
    known = {(c["id"], c["file"]) for c in before}
    return after + [{"id": i, "file": f, "outcome": "open"} for i, f in found if (i, f) not in known]


def keep_on_purpose(conflicts: list[dict], decision_ids: set[str]) -> list[dict]:
    return [{**c, "outcome": "kept"} if c["id"] in decision_ids else c for c in conflicts]
