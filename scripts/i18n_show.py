"""Print the English strings of the given pages that have no translation yet: id<TAB>text."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import i18n
d = json.loads((i18n.I18N / 'strings.json').read_text())
have = set(i18n.load('uk')) & set(i18n.load('ru'))
for k, v in d.items():
    if v['page'] in sys.argv[1:] and k not in have:
        print(k + '\t' + v['en'])
