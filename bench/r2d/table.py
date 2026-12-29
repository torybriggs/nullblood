#!/usr/bin/env python3
"""Prints the JSON lines of run.mjs as a Markdown table: bench/r2d/table.py file.json ..."""
import json, sys
print('| Case | Canvas | CPU p50/p99 | Serial p50/p99 | GPU total | GPU passes (median ms) |\n|---|---|---|---|---|---|')
for path in sys.argv[1:]:
    for line in open(path):
        d = json.loads(line)
        g = d['gpuMs']
        passes = ', '.join(f'{k} {v:.2f}' for k, v in g.items() if k != 'total')
        case = path.rsplit('/', 1)[-1].removesuffix('.json')
        two = lambda k: f"{d[k]['p50']:.2f} / {d[k]['p99']:.2f}"
        print(f"| {case} q{d['quality']} | {d.get('size') or d['device']} | {two('cpuMs')} | {two('serialMs')} | {g.get('total', 0):.2f} | {passes} |")
        if d['errors']: print('ERRORS', d['errors'][:2])
