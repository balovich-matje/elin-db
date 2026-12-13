"""Expand literal alternatives and explicit category selectors, not inferred origins."""
import re


def expand_slot(slot, things, category_child, nutrition, record, records):
    raw = slot['raw'].removeprefix('+')
    if '|' not in raw and not raw.startswith('#'):
        return
    amounts = {}
    for token in raw.split('|'):
        match = re.fullmatch(r'(#?)([a-zA-Z0-9_]+)(?:/([1-9][0-9]*))?', token)
        if not match:
            return
        category, key, quantity = match.groups()
        keys = [k for k, row in things.items() if row['name'] and category_child(row['category'], key)] if category else [key]
        for item in keys:
            if item not in things:
                continue
            if item in ('grass','pasture') and raw == 'grass/5|pasture':
                # Plain resource rows have no nutrition element; allow a per-instance override.
                ref = record(item)
                records[ref].update(rawNutrition=0, rawMainTraits={})
            else:
                ref = nutrition(item)
            if ref:
                amounts[ref] = int(quantity or 1)
    if amounts:
        slot['documentedCandidates'] = list(dict.fromkeys(slot['documentedCandidates'] + list(amounts)))
        slot['candidateCoverage'] = 'partial'
        if '|' in raw:
            slot['amounts'] = amounts
