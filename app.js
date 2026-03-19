// app.js (v3) — 一括共有の自動最適化（最大200枚）＋ ZIP一括ダウンロード対応

const fileInput = document.getElementById('fileInput');
const processBtn = document.getElementById('processBtn');
const ratioSelect = document.getElementById('ratioSelect');
const resolutionSelect = document.getElementById('resolutionSelect');
const preview = document.getElementById('preview');
const progress = document.getElementById('progress');
const saveAllBtn = document.getElementById('saveAllBtn');
const shareAllBtn = document.getElementById('shareAllBtn');

let files = [];
let processed = [];

// ---- UI: ボタン活性/非活性の更新 -----------------------------------------
function updateBulkButtons(){
  const has = processed && processed.length>0;
  if (saveAllBtn) saveAllBtn.disabled = !has;
  if (shareAllBtn) {
    // canShareの有無だけ先に軽くチェック（実際の共有時は自動探索で再判定）
    const probe = new File([new Blob()], 'x.jpg', {type:'image/jpeg'});
    shareAllBtn.disabled = !has || !(navigator.canShare && navigator.canShare({files:[probe]}));
  }
}

// ---- ファイル選択 -----------------------------------------------------------
fileInput.addEventListener('change', (e) => {
  files = Array.from(e.target.files || []);
  processBtn.disabled = files.length === 0;
  processBtn.textContent = `選択${files.length}枚を一括トリミング`;
  preview.innerHTML = '';
  processed = [];
  updateBulkButtons();
});

// ---- 一括トリミング実行 -----------------------------------------------------
processBtn.addEventListener('click', async () => {
  if (!files.length) return;
  processBtn.disabled = true;
  progress.textContent = '準備中…';
  processed = [];
  preview.innerHTML = '';

  const ratio = ratioSelect.value; // 例 "16:9"
  const [rw, rh] = ratio.split(':').map(Number);

  let targetW, targetH;
  const res = resolutionSelect.value;
  if (res === 'auto') {
    const long = 2048;
    if (rw >= rh) { targetW = long; targetH = Math.round(long * rh / rw); }
    else { targetH = long; targetW = Math.round(long * rw / rh); }
  } else {
    [targetW, targetH] = res.split('x').map(Number);
  }

  // 逐次処理（モバイルの発熱/メモリ対策）
  let i = 0;
  for (const f of files) {
    i++;
    progress.textContent = `${i}/${files.length} 処理中…`;
    try {
      const out = await cropOneFile(f, rw, rh, targetW, targetH);
      processed.push(out);
      appendCard(out);
    } catch (err) { console.error(err); }
  }

  progress.textContent = `完了：${processed.length}枚`;
  processBtn.disabled = false;
  updateBulkButtons();
});

// ---- プレビュー用カードの追加 ----------------------------------------------
function appendCard(file){
  const url = URL.createObjectURL(file);
  const card = document.createElement('div');
  card.className = 'card';
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  const img = document.createElement('img');
  img.loading = 'lazy';
  img.src = url;
  img.onload = () => URL.revokeObjectURL(url);
  thumb.appendChild(img);

  const meta = document.createElement('div');
  meta.className = 'meta';

  const saveBtn = document.createElement('button');
  saveBtn.textContent = '保存';
  saveBtn.addEventListener('click', () => saveFile(file));

  const shareBtn = document.createElement('button');
  shareBtn.textContent = '共有…';
  shareBtn.addEventListener('click', () => shareFile(file));

  meta.appendChild(saveBtn);
  if (navigator.canShare && navigator.canShare({ files: [file] })) meta.appendChild(shareBtn);

  card.appendChild(thumb);
  card.appendChild(meta);
  preview.appendChild(card);
}

// ---- 個別保存（ダウンロード） ----------------------------------------------
async function saveFile(file){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---- 個別共有（共有シート / 非対応なら保存にフォールバック） --------------
async function shareFile(file){
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })){
    try { await navigator.share({ files: [file], title: 'トリミング画像', text: file.name }); }
    catch(e){ console.warn(e); }
  } else { saveFile(file); }
}

// ---- 一括ダウンロード（ZIP） ----------------------------------------------
saveAllBtn?.addEventListener('click', async()=>{
  if (!processed.length) return;
  if (!window.JSZip) { alert('ZIPライブラリの読み込みに失敗しました。リロードして再試行してください。'); return; }

  progress.textContent = 'ZIP作成中…';
  const zip = new JSZip();
  const folder = zip.folder('cropped');
  let i=0;
  for (const f of processed){
    i++;
    const arrayBuf = await f.arrayBuffer();
    folder.file(f.name, arrayBuf);
    progress.textContent = `ZIP作成中… (${i}/${processed.length})`;
  }
  const blob = await zip.generateAsync({type:'blob'});
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = 'cropped_images.zip';
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove();},1000);
  progress.textContent = 'ZIPダウンロードを開始しました';
});

// ---- 一括共有：200枚対応（その場で最大枚数を自動検出→分割共有） ----------
shareAllBtn?.addEventListener('click', async()=>{
  if (!processed.length) return;
  try{
    // 探索上限は200枚。まずは32枚で試し、ダメなら半減、通ればその枚数で分割共有。
    let maxTry = Math.min(processed.length, 200);
