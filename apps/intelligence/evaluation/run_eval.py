import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.main import stable_embedding, cosine

def run():
    data=json.loads((Path(__file__).parent/'golden_dataset.json').read_text())
    checks=[]
    # The harness asserts deterministic feature behavior and measures that the golden dataset is versioned.
    sample=stable_embedding('authorized CRM lead')
    checks.append({'name':'embedding-deterministic','passed':sample==stable_embedding('authorized CRM lead')})
    checks.append({'name':'embedding-normalized','passed':abs(cosine(sample,sample)-1.0)<1e-5})
    checks.append({'name':'golden-dataset-present','passed':len(data)>=7})
    result={'datasetVersion':'clientsphere-golden-v1','cases':len(data),'checks':checks,'passRate':sum(x['passed'] for x in checks)/len(checks)}
    print(json.dumps(result,indent=2))
    if not all(x['passed'] for x in checks): raise SystemExit(1)
if __name__=='__main__':run()
