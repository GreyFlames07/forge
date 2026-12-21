#!/usr/bin/env bash
# Generic smoke operation: validates the invocation and writes real local artifacts.
set -euo pipefail
python3 - "$@" <<'PY'
import json
import os
import sys
from pathlib import Path
from xml.etree.ElementTree import Element, SubElement, ElementTree

invocation = json.loads(Path(os.environ['FORGE_INPUT']).read_text())
assert invocation['id'] == os.environ['FORGE_RUN_ID']
assert (invocation['environment'] or '') == os.environ['FORGE_ENVIRONMENT']
assert invocation['arguments'] == sys.argv[1:]
output = Path(os.environ['FORGE_OUTPUT_DIR'])
artifact = output / 'observed.json'
artifact.write_text(json.dumps({'arguments': sys.argv[1:], 'inputs': invocation['inputs']}))
result = {
    'schema_version': '1.0.0', 'run_id': invocation['id'],
    'repository_id': invocation['repository_id'], 'environment': invocation['environment'],
    'actual_sha': invocation['source']['actual_sha'],
    'working_tree_digest': invocation['source']['working_tree_digest'],
    'state': 'succeeded', 'artifacts': ['observed.json'],
}
if invocation['operation'] == 'test':
    suite = Element('testsuite', tests='1')
    SubElement(suite, 'testcase', classname='smoke', name='invocation_contract')
    ElementTree(suite).write(output / 'junit.xml')
    result['reports'] = [{'format': 'junit', 'path': 'junit.xml'}]
if invocation['operation'] == 'deploy':
    # A disposable local deployment, not a claim about a cloud provider.
    deployed = output / 'deployment'
    deployed.mkdir()
    (deployed / 'health.txt').write_text('healthy')
    assert (deployed / 'health.txt').read_text() == 'healthy'
    result['deployment'] = {'id': invocation['id'], 'url': deployed.as_uri(), 'health': 'healthy'}
Path(os.environ['FORGE_RESULT']).write_text(json.dumps(result))
PY
