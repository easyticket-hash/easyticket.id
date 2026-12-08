"""One-time source handoff: copy public assets and verify their original Git blob IDs.
Only runs in the dedicated handoff branch; no deployment, credentials, or database operations.
"""
import concurrent.futures,hashlib,json,pathlib,shutil,tempfile,time,urllib.request,urllib.parse
root=pathlib.Path(__file__).resolve().parent.parent
items=json.loads((root/'docs/source-assets.json').read_text())
groups={}
for item in items:groups.setdefault(item['sha'],[]).append(item)
def blob_sha(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
def download(group):
 item=group[0]
 existing=next((root/r['path'] for r in group if (root/r['path']).is_file()),None)
 data=existing.read_bytes() if existing else None
 if data is not None and blob_sha(data)!=item['sha']:raise ValueError('Existing asset checksum mismatch: '+item['path'])
 if data is None:
  url=item['source'];parts=urllib.parse.urlsplit(url)
  if parts.scheme!='https' or parts.netloc!='easyticket-explore-book.khairani0894.chatgpt.site':raise ValueError('Unexpected source origin')
  for attempt in range(3):
   try:
    with urllib.request.urlopen(url,timeout=90) as response:data=response.read()
    if len(data)!=item['size'] or blob_sha(data)!=item['sha']:raise ValueError('Source asset checksum mismatch: '+item['path'])
    break
   except Exception:
    if attempt==2:raise
    time.sleep(2)
 for row in group:
  target=(root/row['path']).resolve()
  if root not in target.parents or not row['path'].startswith(('apps/website/','apps/partner-hub-uat/')):raise ValueError('Invalid target path')
  target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
 return len(group)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
 counts=list(pool.map(download,groups.values()))
report={'status':'verified','binaryFiles':sum(counts),'uniqueBlobs':len(groups),'sourceOrigin':'https://easyticket-explore-book.khairani0894.chatgpt.site','verification':'Every asset matched original file size and Git blob SHA-1. No production data or credential accessed.'}
(root/'docs/ASSET-VERIFICATION.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
# This workflow is for a one-time handoff, not an ongoing automation.
workflow=root/'.github/workflows/import-easyticket-assets.yml'
if workflow.exists():workflow.unlink()
