// Minimal, dependency-free chart/indicator scanner.
// Accepts CSV with headers: Date,Open,High,Low,Close,Volume
// Draws price & indicator lines and prints latest Buy/Sell/Hold signal.
// Not financial advice.

const fileInput = document.getElementById('fileInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const strategySel = document.getElementById('strategy');
const smaParams = document.getElementById('smaParams');
const rsiParams = document.getElementById('rsiParams');
const macdParams = document.getElementById('macdParams');
const signalBox = document.getElementById('signalBox');
const explainBox = document.getElementById('explainBox');

const canvas = document.getElementById('chartCanvas');
const ctx = canvas.getContext('2d');

let rows = [];

strategySel.addEventListener('change', () => {
  smaParams.style.display = strategySel.value === 'sma' ? '' : 'none';
  rsiParams.style.display = strategySel.value === 'rsi' ? '' : 'none';
  macdParams.style.display = strategySel.value === 'macd' ? '' : 'none';
});

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  rows = parseCSV(text);
  drawChart([], rows.map(r=>r.Close), rows.map(r=>r.Date), "Price");
  signalBox.textContent = "Data loaded";
  explainBox.textContent = `Loaded ${rows.length} rows.`;
});

analyzeBtn.addEventListener('click', () => {
  if (!rows.length) {
    signalBox.textContent = "No data";
    explainBox.textContent = "Please load a CSV file first.";
    return;
  }
  const closes = rows.map(r=>r.Close);
  const dates = rows.map(r=>r.Date);

  let signal = "Hold";
  let details = "";

  if (strategySel.value === 'sma') {
    const shortLen = Math.max(2, parseInt(document.getElementById('smaShort').value,10)||20);
    const longLen = Math.max(shortLen+1, parseInt(document.getElementById('smaLong').value,10)||50);
    const smaS = SMA(closes, shortLen);
    const smaL = SMA(closes, longLen);
    drawChart([smaS, smaL], closes, dates, `SMA ${shortLen} / ${longLen}`);
    const cross = lastCrossover(smaS, smaL);
    if (cross === 'bull') { signal = "Buy"; details = `Short SMA crossed above Long SMA.`; }
    else if (cross === 'bear') { signal = "Sell"; details = `Short SMA crossed below Long SMA.`; }
    else { signal = "Hold"; details = "No recent crossover."; }
  }

  if (strategySel.value === 'rsi') {
    const len = Math.max(2, parseInt(document.getElementById('rsiLen').value,10)||14);
    const ob = parseFloat(document.getElementById('rsiOb').value)||70;
    const os = parseFloat(document.getElementById('rsiOs').value)||30;
    const rsi = RSI(closes, len);
    drawChart([rsi], closes, dates, `RSI ${len}` , true);
    const last = rsi[rsi.length-1];
    if (last < os) { signal = "Buy"; details = `RSI ${last.toFixed(1)} < ${os} (oversold).`; }
    else if (last > ob) { signal = "Sell"; details = `RSI ${last.toFixed(1)} > ${ob} (overbought).`; }
    else { signal = "Hold"; details = `RSI ${last ? last.toFixed(1) : '—'} between ${os}-${ob}.`; }
  }

  if (strategySel.value === 'macd') {
    const fast = Math.max(2, parseInt(document.getElementById('macdFast').value,10)||12);
    const slow = Math.max(fast+1, parseInt(document.getElementById('macdSlow').value,10)||26);
    const sig = Math.max(2, parseInt(document.getElementById('macdSig').value,10)||9);
    const {macd, signalLine} = MACD(closes, fast, slow, sig);
    drawChart([macd, signalLine], closes, dates, `MACD ${fast},${slow},${sig}`, true);
    const cross = lastCrossover(macd, signalLine);
    if (cross === 'bull') { signal = "Buy"; details = "MACD crossed above its signal line."; }
    else if (cross === 'bear') { signal = "Sell"; details = "MACD crossed below its signal line."; }
    else { signal = "Hold"; details = "No recent MACD/signal crossover."; }
  }

  signalBox.textContent = signal;
  explainBox.textContent = details;
});

// ---------- CSV Parser ----------
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = lines.shift().split(',').map(h=>h.trim().toLowerCase());
  const idx = {
    date: header.indexOf('date'),
    open: header.indexOf('open'),
    high: header.indexOf('high'),
    low: header.indexOf('low'),
    close: header.indexOf('close'),
    volume: header.indexOf('volume'),
  };
  const out = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const cols = splitCSVLine(line);
    const row = {
      Date: cols[idx.date],
      Open: parseFloat(cols[idx.open]),
      High: parseFloat(cols[idx.high]),
      Low: parseFloat(cols[idx.low]),
      Close: parseFloat(cols[idx.close]),
      Volume: parseFloat(cols[idx.volume])
    };
    if (isFinite(row.Close)) out.push(row);
  }
  return out;
}

function splitCSVLine(line) {
  // Handles simple CSV with quoted fields
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i=0;i<line.length;i++) {
    const ch = line[i];
    if (ch === '"' ) {
      if (inQuotes && line[i+1] === '"') { cur += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur);
      cur='';
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result.map(s=>s.trim());
}

// ---------- Technical Indicators ----------
function SMA(arr, len) {
  const out = new Array(arr.length).fill(null);
  let sum = 0;
  for (let i=0;i<arr.length;i++) {
    sum += arr[i];
    if (i>=len) sum -= arr[i-len];
    if (i>=len-1) out[i] = sum/len;
  }
  return out;
}

function EMA(arr, len) {
  const out = new Array(arr.length).fill(null);
  const k = 2/(len+1);
  let prev = null;
  for (let i=0;i<arr.length;i++) {
    const price = arr[i];
    if (i === 0) { prev = price; out[i]=price; continue; }
    prev = price*k + prev*(1-k);
    out[i] = prev;
  }
  return out;
}

function RSI(closes, len=14) {
  const out = new Array(closes.length).fill(null);
  let gains=0, losses=0;
  for (let i=1;i<=len;i++) {
    const diff = closes[i]-closes[i-1];
    if (diff>=0) gains += diff; else losses += -diff;
  }
  gains /= len; losses /= len;
  out[len] = 100 - 100/(1 + (gains/(losses||1e-12)));
  for (let i=len+1;i<closes.length;i++) {
    const diff = closes[i]-closes[i-1];
    const gain = diff>0?diff:0;
    const loss = diff<0?-diff:0;
    gains = (gains*(len-1) + gain)/len;
    losses = (losses*(len-1) + loss)/len;
    const rs = gains/(losses||1e-12);
    out[i] = 100 - 100/(1+rs);
  }
  return out;
}

function MACD(closes, fast=12, slow=26, signal=9) {
  const emaFast = EMA(closes, fast);
  const emaSlow = EMA(closes, slow);
  const macd = closes.map((_,i)=> (emaFast[i]!=null && emaSlow[i]!=null) ? (emaFast[i]-emaSlow[i]) : null);
  const macdVals = macd.map(v=> v==null? null : v);
  // Build signal line only where macd is defined
  const filtered = macdVals.map(v => v==null ? 0 : v);
  const sigLine = EMA(filtered, signal).map((v,i)=> macdVals[i]==null? null : v);
  return { macd, signalLine: sigLine };
}

function lastCrossover(a,b) {
  // Returns 'bull' if a crossed above b most recently; 'bear' if below; null otherwise
  let last=null;
  for (let i=1;i<a.length;i++) {
    if (a[i]==null || b[i]==null || a[i-1]==null || b[i-1]==null) continue;
    const prevDiff = a[i-1]-b[i-1];
    const diff = a[i]-b[i];
    if (prevDiff<=0 && diff>0) last='bull';
    if (prevDiff>=0 && diff<0) last='bear';
  }
  return last;
}

// ---------- Charting ----------
function drawChart(indicatorSets, closes, dates, label, isOscillator=false) {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const W = canvas.width, H = canvas.height;
  const padL=60, padR=20, padT=20, padB=30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Scale
  let series = [closes, ...(indicatorSets||[])].filter(s=>s && s.length);
  if (isOscillator) {
    // use indicator scale only
    series = indicatorSets;
  }
  let min = Infinity, max = -Infinity;
  for (const s of series) {
    for (const v of s) {
      if (v==null || !isFinite(v)) continue;
      if (v<min) min=v;
      if (v>max) max=v;
    }
  }
  if (!isFinite(min) || !isFinite(max)) { min=0; max=1; }
  if (Math.abs(max-min) < 1e-9) { max+=1; min-=1; }

  const x = i => padL + (i/(closes.length-1))*plotW;
  const y = v => padT + (1 - (v-min)/(max-min))*plotH;

  // Axes
  ctx.strokeStyle = '#334';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, H-padB);
  ctx.lineTo(W-padR, H-padB);
  ctx.stroke();

  // Y ticks
  ctx.fillStyle = '#9fb0c3';
  ctx.font = '12px system-ui';
  for (let t=0;t<=4;t++) {
    const v = min + (t/4)*(max-min);
    const yy = y(v);
    ctx.strokeStyle = '#1b2433';
    ctx.beginPath();
    ctx.moveTo(padL, yy);
    ctx.lineTo(W-padR, yy);
    ctx.stroke();
    ctx.fillText(v.toFixed(2), 6, yy+4);
  }

  // X ticks (dates)
  const step = Math.max(1, Math.floor(dates.length/6));
  for (let i=0;i<dates.length;i+=step) {
    const xx = x(i);
    ctx.fillText(String(dates[i]).slice(0,10), xx-20, H-10);
  }

  // Price line (unless oscillator-only plot)
  if (!isOscillator) {
    drawLine(closes, '#7eb6ff', 2, x, y);
  }

  // Indicators
  const palette = ['#ffd27e','#ff8ea3','#a5ff95','#d1aaff','#9be7ff','#ffe39b'];
  indicatorSets?.forEach((set, idx) => {
    drawLine(set, palette[idx%palette.length], 2, x, y);
  });

  // Title
  ctx.fillStyle = '#e8eef3';
  ctx.font = '14px system-ui';
  ctx.fillText(label, padL+8, padT+16);
}

function drawLine(arr, strokeStyle, width, x, y) {
  const ctx2 = ctx;
  ctx2.strokeStyle = strokeStyle;
  ctx2.lineWidth = width;
  ctx2.beginPath();
  let started=false;
  for (let i=0;i<arr.length;i++) {
    const v = arr[i];
    if (v==null || !isFinite(v)) continue;
    const xx = x(i), yy = y(v);
    if (!started) { ctx2.moveTo(xx, yy); started=true; }
    else ctx2.lineTo(xx, yy);
  }
  ctx2.stroke();
}
