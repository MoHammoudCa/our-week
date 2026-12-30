"""The common English words used in made-up titles: python3 model/words.py words.json      needs: pip install wordfreq"""
import json, re, sys
from wordfreq import top_n_list
skip = set("""sunday monday tuesday wednesday thursday friday saturday today tomorrow tonight noon midnight morning evening night afternoon
january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
mon tue tues wed thu thur thurs fri sat sun am pm every each daily weekly monthly yearly until till except and then add put move change push shift
for from to at on in by with""".split())
json.dump([w for w in top_n_list('en', 16500) if re.fullmatch('[a-z]{3,14}', w) and w not in skip], open(sys.argv[1], 'w'))
